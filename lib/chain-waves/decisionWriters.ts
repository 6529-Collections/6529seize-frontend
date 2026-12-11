import type { Hex } from "viem";
import type { Config } from "wagmi";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { DecisionCreateBody, GroupRef } from "@/lib/chain/codec/ops";
import { ChainGatewayError, chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  assertDecisionCreatable,
  decisionConfigOf,
  decisionDocuments,
} from "./decisionConfig";
import { createdDecisionId, decisionCreate, decisionOpen } from "./decisionOps";
import { freshDocNonce, storeDoc } from "./docs";
import { sendWalletWrite, type ChainEntryStage } from "./entryWriters";
import { wavesGateway, type ChainDecision, type ChainWave } from "./gateway";
import { chainIdOf, LegacyObjectKind, resolveGroup, resolveWave } from "./ids";
import { assertGatewayReady, identityOfWallet, walletSigning } from "./signing";

/** For the page that finds a step 1 a reload left: the decision it made. */
export { createdDecisionId } from "./decisionOps";

/**
 * Publishing a decision on the 6529 Network: two transactions, both signed
 * by the connected wallet of a wave manager (the chain takes neither from a
 * session key). Step 1, DECISION_CREATE, makes the decision as a DRAFT;
 * step 2, DECISION_OPEN, publishes it. Each returns once a block holds it,
 * and its block is then followed until final (inBlockWatch.ts). A DRAFT
 * left by a step 2 that didn't go in is opened later with
 * `openChainDecision`.
 */

export type ChainDecisionStep = 1 | 2;

/** The decision step 1 made, so step 2 (now or later) can open it. */
interface ChainDecisionReceipt {
  readonly decisionId: Hex;
  readonly createTxId: Hex;
  readonly waveId: Hex;
}

/**
 * A step 1 the wallet signed: the decision it makes, its transaction, and
 * when that transaction's time to go into a block ends (ms; null when its
 * draft gives none).
 */
interface ChainDecisionSent {
  readonly decisionId: Hex;
  readonly createTxId: Hex;
  readonly expiresAt: number | null;
}

/**
 * A step the 6529 Network took but that no block held when the wait ended.
 * It may still land, and the page says so. After step 1 it offers step 2
 * alone, on the decision `receipt` names, never a second step 1; after
 * step 2 it offers nothing more until the page knows where it stands.
 */
class ChainDecisionPendingError extends ChainOperationError {
  constructor(
    message: string,
    readonly step: ChainDecisionStep,
    readonly receipt: ChainDecisionReceipt | null,
    /** The step's expiresAt (ms), or null when its draft gave none. */
    readonly expiresAt: number | null = null
  ) {
    super("timeout", message);
    this.name = "ChainDecisionPendingError";
  }
}

const CREATE_PENDING =
  "Your decision was sent to the 6529 Network but isn't in a block yet. It may still land, so open it in a few minutes rather than publish it again.";
const OPEN_PENDING =
  "Opening your decision was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes.";
const NOT_MANAGER = "Only a wave manager can create or open a decision here.";
const TOO_LATE =
  "This draft's first result time has passed, so it can't be opened. Changing its schedule isn't on this site yet.";
const SENT_ELSEWHERE =
  "Another tab of this browser sent this decision's step 1 first, so this tab didn't send its own.";

/**
 * A DRAFT that can't be opened any more: its first result time has passed.
 * The page that made it may publish the decision again.
 */
class ChainDecisionTooLateError extends ChainOperationError {
  readonly tooLate = true;
  constructor() {
    super("rejected", TOO_LATE);
    this.name = "ChainDecisionTooLateError";
  }
}

/**
 * A step 1 the wallet signed that this page didn't send: another tab of
 * this browser had sent its own step 1 for the draft by then.
 */
class ChainDecisionSentElsewhereError extends ChainOperationError {
  readonly sentElsewhere = true;
  constructor() {
    super("stated", SENT_ELSEWHERE);
    this.name = "ChainDecisionSentElsewhereError";
  }
}

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const NO_GROUP: GroupRef = { groupId: ZERO_WORD, version: 0 };
/** A clock a little off leaves the edge of a time to the chain. */
const CLOCK_MARGIN_MS = 60_000;

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

type Report = (step: ChainDecisionStep, stage: ChainEntryStage) => void;
/** Told each step's transaction once a block holds it. */
type OnInBlock = (step: ChainDecisionStep, txId: Hex) => void;

/** Throws unless `principalId` manages the open wave, as the chain reads it. */
async function assertManager(
  wave: Pick<ChainWave, "waveId" | "status">,
  principalId: Hex,
  signal: AbortSignal | undefined
): Promise<void> {
  if (wave.status !== "open") {
    refuse("This wave is closed.");
  }
  const rights = await wavesGateway.getWaveRights(
    wave.waveId,
    principalId,
    signal
  );
  if (rights?.isManager !== true) {
    refuse(NOT_MANAGER);
  }
}

/** A 6529.io group as the decision's GroupRef: its current version. */
async function groupRefOf(
  groupId: string | null | undefined,
  signal: AbortSignal | undefined
): Promise<GroupRef> {
  if (!groupId) {
    return NO_GROUP;
  }
  const group = await resolveGroup(groupId, signal);
  return { groupId: group.groupId, version: 0 };
}

/** A REP decision's creditor, as the principal the chain knows it by. */
async function creditorOf(
  draft: ApiCompetitionDraftInput,
  signal: AbortSignal | undefined
): Promise<Hex> {
  const profileId = draft.voting.creditor_id;
  if (draft.voting.credit_type !== ApiWaveCreditType.Rep || !profileId) {
    return ZERO_WORD;
  }
  const principalId = chainIdOf(profileId, LegacyObjectKind.PROFILE);
  const identity =
    principalId === null
      ? null
      : await chainGateway.getIdentity(principalId, signal);
  if (identity === null || principalId === null) {
    return refuse(
      "The identity whose REP this decision counts isn't on the 6529 Network yet."
    );
  }
  return principalId;
}

const timeOf = (value: unknown): number => {
  const parsed =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Whether a DRAFT's first result time has passed, so it can't be opened. */
const tooLateToOpen = (decision: ChainDecision): boolean => {
  const firstResult = timeOf(decision.config["firstResult"]);
  return firstResult !== 0 && firstResult <= Date.now() + CLOCK_MARGIN_MS;
};

/**
 * Step 2: opens the DRAFT `decisionId`, signed by the wallet. Returns the
 * transaction a block holds, or null when the decision was already open.
 */
async function openDecision({
  config,
  wallet,
  principalId,
  decisionId,
  report,
  scope,
  signal,
}: {
  readonly config: Config;
  readonly wallet: Hex;
  readonly principalId: Hex;
  readonly decisionId: Hex;
  readonly report: Report;
  readonly scope: string;
  readonly signal: AbortSignal | undefined;
}): Promise<Hex | null> {
  report(2, "preparing");
  const decision = await wavesGateway.getDecision(decisionId, signal);
  if (decision === null) {
    return refuse(
      "This decision isn't on the 6529 Network yet. Try again in a minute."
    );
  }
  if (decision.status === "published") {
    return null;
  }
  if (decision.status !== "draft") {
    refuse(
      "This draft changed on the 6529 Network since you opened it. Reload the page."
    );
  }
  if (tooLateToOpen(decision)) {
    throw new ChainDecisionTooLateError();
  }
  const wave = await wavesGateway.getWave(decision.waveId, signal);
  if (wave === null) {
    return refuse("This wave isn't on the 6529 Network.");
  }
  await assertManager(wave, principalId, signal);
  const opened = await sendWalletWrite(
    (actor) =>
      decisionOpen(principalId, actor, {
        decisionId,
        expectedConfigVersion: decision.configVersion,
      }),
    walletSigning(config, wallet),
    {
      pending: () =>
        new ChainDecisionPendingError(OPEN_PENDING, 2, {
          decisionId,
          createTxId: ZERO_WORD,
          waveId: decision.waveId,
        }),
      onStage: (stage) => report(2, stage),
      signal,
      about: { scope },
    }
  );
  return opened.txId;
}

/**
 * Publishes a decision draft on the 6529 Network: checks the signer
 * manages the wave and the settings are ones the chain takes, stores the
 * decision's documents, then sends step 1 and, once a block holds it,
 * step 2. `onCreated` hears step 1's decision as soon as a block holds it,
 * so the page can offer step 2 again if step 2 doesn't go in.
 */
export async function writeChainDecision(
  config: Config,
  wallet: Hex,
  input: {
    /** The wave's chain id, or its 6529.io id when it was imported. */
    readonly waveId: string;
    /** 6529.io's id for the wave, which the pages hold the write under. */
    readonly scope: string;
    readonly draft: ApiCompetitionDraftInput;
    readonly onProgress?: Report | undefined;
    /** Hears step 1 once the wallet signs it, before it is sent. */
    readonly onSigned?: ((sent: ChainDecisionSent) => void) | undefined;
    /**
     * Read once the wallet signs step 1, before anything else: false keeps
     * it unsent, as when another tab of this browser has sent its own.
     */
    readonly mayStillSend?: (() => boolean) | undefined;
    readonly onCreated?: ((receipt: ChainDecisionReceipt) => void) | undefined;
    readonly onInBlock?: OnInBlock | undefined;
  },
  signal?: AbortSignal
): Promise<ChainDecisionReceipt & { readonly openTxId: Hex | null }> {
  const report: Report = (step, stage) => input.onProgress?.(step, stage);
  report(1, "preparing");
  await assertGatewayReady(signal);
  const author = await identityOfWallet(wallet, signal);
  const wave = await resolveWave(input.waveId, signal);
  await assertManager(wave, author.principalId, signal);
  const settings = decisionConfigOf(input.draft, Date.now());
  const [submitGroup, voteGroup, creditor] = await Promise.all([
    groupRefOf(input.draft.participation.scope.group_id, signal),
    groupRefOf(input.draft.voting.scope.group_id, signal),
    creditorOf(input.draft, signal),
  ]);
  const documents = decisionDocuments(input.draft, freshDocNonce());
  const body: DecisionCreateBody = {
    waveId: wave.waveId,
    expectedVersion: wave.version,
    submitGroup,
    voteGroup,
    metadataCid: documents.decision.cid,
    decision: {
      ...settings,
      creditor,
      outcomeTemplateHash: documents.outcomeTemplateHash,
    },
  };
  assertDecisionCreatable(body, author.principalId);
  if (documents.template !== null) {
    await storeDoc(documents.template.bytes, signal);
  }
  await storeDoc(documents.decision.bytes, signal);
  const receiptOf = (txId: Hex): ChainDecisionReceipt => ({
    decisionId: createdDecisionId(txId),
    createTxId: txId,
    waveId: wave.waveId,
  });
  const pendingOf = (txId: Hex, expiresAt: number | null) =>
    new ChainDecisionPendingError(
      CREATE_PENDING,
      1,
      receiptOf(txId),
      expiresAt
    );
  let signed: { readonly txId: Hex; readonly expiresAt: number | null } | null =
    null;
  const signing = walletSigning(config, wallet);
  const created = await sendWalletWrite(
    (actor) => decisionCreate(author.principalId, actor, body),
    {
      ...signing,
      signer: {
        ...signing.signer,
        sign: async (draft) => {
          const signature = await signing.signer.sign(draft);
          if (input.mayStillSend?.() === false) {
            throw new ChainDecisionSentElsewhereError();
          }
          return signature;
        },
      },
    },
    {
      pending: pendingOf,
      onStage: (stage) => report(1, stage),
      onSigned: (txId, expiresAt) => {
        signed = { txId, expiresAt };
        input.onSigned?.({
          decisionId: createdDecisionId(txId),
          createTxId: txId,
          expiresAt,
        });
      },
      signal,
      about: { scope: input.scope },
    }
  ).catch((error: unknown) => {
    // A 500 or 501 after the gateway took the signed step 1 can come after
    // it relayed it: step 1 may still land, as after a wait that ends.
    if (
      signed !== null &&
      error instanceof ChainGatewayError &&
      error.status >= 500
    ) {
      throw pendingOf(signed.txId, signed.expiresAt);
    }
    throw error;
  });
  const receipt = receiptOf(created.txId);
  input.onCreated?.(receipt);
  input.onInBlock?.(1, created.txId);
  const openTxId = await openDecision({
    config,
    wallet,
    principalId: author.principalId,
    decisionId: receipt.decisionId,
    report,
    scope: input.scope,
    signal,
  });
  if (openTxId !== null) {
    input.onInBlock?.(2, openTxId);
  }
  return { ...receipt, openTxId };
}

/** Step 2 alone: opens a DRAFT decision step 1 made earlier. */
export async function openChainDecision(
  config: Config,
  wallet: Hex,
  input: {
    readonly decisionId: Hex;
    readonly scope: string;
    readonly onProgress?: Report | undefined;
    readonly onInBlock?: OnInBlock | undefined;
  },
  signal?: AbortSignal
): Promise<Hex | null> {
  const report: Report = (step, stage) => input.onProgress?.(step, stage);
  report(2, "preparing");
  await assertGatewayReady(signal);
  const author = await identityOfWallet(wallet, signal);
  const openTxId = await openDecision({
    config,
    wallet,
    principalId: author.principalId,
    decisionId: input.decisionId,
    report,
    scope: input.scope,
    signal,
  });
  if (openTxId !== null) {
    input.onInBlock?.(2, openTxId);
  }
  return openTxId;
}

/**
 * Where a decision this browser made stands at the head of the 6529
 * Network: a draft that can still be opened, a draft whose first result
 * time has passed (`too_late`), published (or past that), or null when no
 * block holds it.
 */
export async function chainDecisionNow(
  decisionId: Hex,
  signal?: AbortSignal
): Promise<"draft" | "too_late" | "published" | null> {
  const decision = await wavesGateway.getDecision(decisionId, signal);
  if (decision === null) {
    return null;
  }
  if (decision.status !== "draft") {
    return "published";
  }
  return tooLateToOpen(decision) ? "too_late" : "draft";
}

/**
 * Where a step 1 stands now, from its transaction: on its way to a block
 * (`pending`), in a block not final, final, refused once final, or `gone`
 * when the node holds it neither in a block nor on its way to one.
 */
export async function sentStepOne(
  createTxId: Hex,
  signal?: AbortSignal
): Promise<"pending" | "in_block" | "final" | "failed" | "gone"> {
  const { tx } = await chainGateway.readTx(createTxId, signal);
  if (tx === null) {
    return "gone";
  }
  if (tx.status === "final" || (tx.status === "in_block" && tx.final === true)) {
    return "final";
  }
  if (tx.status === "failed") {
    // A refusal in a block not final may not stand.
    return tx.final === false ? "in_block" : "failed";
  }
  return tx.status;
}
