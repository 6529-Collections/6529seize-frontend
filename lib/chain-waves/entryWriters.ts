import type { Hex } from "viem";
import type { Config } from "wagmi";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { freshDocNonce, storeDoc } from "./docs";
import {
  editExpiresAt,
  isEditWindowOpen,
  isResultDueSoon,
  resultDueAt,
} from "./entryEdit";
import {
  assertCanSubmit,
  assertDecisionOpen,
  assertInSubmitGroup,
  getCheckedDecision,
  isTakingEntries,
  resolveEntryDecision,
  resolveLatestEntry,
} from "./entryGateway";
import {
  buildEntryManifest,
  entryFieldsOf,
  entryManifestDocument,
  type EntryConsent,
  type EntryFields,
} from "./entryManifest";
import {
  createdEntryId,
  submissionCreate,
  submissionEdit,
  submissionWithdraw,
} from "./entryOps";
import type { ChainDecision, ChainEntry } from "./gateway";
import type { InBlockAbout } from "./inBlock";
import type { ChainOperationRequest } from "./ops";
import {
  identityOfWallet,
  runChainWrite,
  walletSigning,
  type ChainSigning,
} from "./signing";

/**
 * Entries and their withdrawal on the 6529 Network. The connected wallet
 * signs each (never a session key: the chain takes neither from one), and
 * each returns once a block holds it with its result known; its block is
 * then followed until final (inBlockWatch.ts).
 */

export interface ChainEntryReceipt {
  readonly entryId: Hex;
  readonly txId: Hex;
  readonly decisionId: Hex;
  readonly manifestHash: Hex;
  readonly contentCid: Hex;
}

/**
 * Where a write stands: getting it ready (the reads, the manifest, the
 * draft: "preparing"), a wallet prompt open ("wallet"), the signed write
 * on its way and waiting for a block ("sending"), or in a block, until
 * 6529.io lists it once its block is final ("in_block", or "waiting" while
 * the block it was in isn't kept: the writers here stop before them; the
 * pages that hold an entry say them). Nothing goes to
 * the chain before "sending", so a write that fails earlier sent nothing.
 */
export type ChainEntryStage =
  | "preparing"
  | "wallet"
  | "sending"
  | "in_block"
  | "waiting";

/**
 * Runs one wallet prompt, so the stage says the wallet is asked while it
 * is open.
 */
export type ChainWalletPrompt = <T>(ask: () => Promise<T>) => Promise<T>;

/**
 * A write the 6529 Network took but that no block held when the wait ended.
 * It may still land, so sending it again can make a second one: the UI
 * says so and offers no retry. `receipt` names the entry a
 * SUBMISSION_CREATE makes.
 */
export class ChainEntryPendingError extends ChainOperationError {
  constructor(
    message: string,
    readonly receipt: ChainEntryReceipt | null
  ) {
    super("timeout", message);
    this.name = "ChainEntryPendingError";
  }
}

const ENTRY_PENDING =
  "Your entry was sent to the 6529 Network but isn't in a block yet. It may still land, so check in a few minutes before you send it again.";
const WITHDRAWAL_PENDING =
  "Your withdrawal was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes.";

const lower = (value: string): string => value.toLowerCase();
const MAX_CAUSE_DEPTH = 5;

/**
 * The wallet's "declined" when a wrapper error carries it as a cause, so
 * every caller tells a declined prompt from a failure the same way.
 */
function declinedOr(error: unknown): unknown {
  let current: unknown = error;
  for (
    let depth = 0;
    depth < MAX_CAUSE_DEPTH && current !== null && current !== undefined;
    depth += 1
  ) {
    if (isUserRejectedSigningError(current)) {
      return current;
    }
    current =
      typeof current === "object"
        ? (current as { cause?: unknown }).cause
        : null;
  }
  return error;
}

/** A consent's wallet prompt: the stage is the wallet's while it is open. */
const stagedPrompt =
  (
    onStage: ((stage: ChainEntryStage) => void) | undefined
  ): ChainWalletPrompt =>
  async (ask) => {
    onStage?.("wallet");
    try {
      return await ask();
    } finally {
      onStage?.("preparing");
    }
  };

/**
 * Signs and sends one wallet write, reporting its stage, and waits until a
 * block holds it. A wait that ends after the signature reads as pending,
 * not as a failure: the write is out. Decisions use it too. `onSigned`
 * hears the transaction and its expiresAt (ms, null when its draft gives
 * none) once the wallet signs, before it is sent. `beforeSign` runs once
 * the draft is back, before the wallet opens: its refusal signs nothing.
 */
export async function sendWalletWrite(
  build: (actor: ChainActor) => ChainOperationRequest,
  signing: ChainSigning,
  {
    pending,
    onStage,
    onSigned,
    beforeSign,
    signal,
    about,
  }: {
    /** The error for a write signed and sent that no block held in time. */
    readonly pending: (
      txId: Hex,
      expiresAt: number | null
    ) => ChainOperationError;
    readonly onStage: ((stage: ChainEntryStage) => void) | undefined;
    readonly onSigned?:
      | ((txId: Hex, expiresAt: number | null) => void)
      | undefined;
    readonly beforeSign?: (() => Promise<void>) | undefined;
    readonly signal: AbortSignal | undefined;
    readonly about: InBlockAbout;
  }
) {
  // Set by the signer, so the catch below sees it.
  const signed: { txId: Hex | null; expiresAt: number | null } = {
    txId: null,
    expiresAt: null,
  };
  const staged: ChainSigning = {
    actor: signing.actor,
    signer: {
      keyType: signing.signer.keyType,
      sign: async (draft) => {
        // Only when given, so the other writes ask the wallet as before.
        if (beforeSign) {
          await beforeSign();
        }
        onStage?.("wallet");
        const signature = await signing.signer.sign(draft);
        signed.txId = draft.txId;
        signed.expiresAt = draftExpiresAt(draft);
        try {
          onSigned?.(signed.txId, signed.expiresAt);
        } catch {
          // The write is signed and goes out: what hears it can't fail it.
        }
        onStage?.("sending");
        return signature;
      },
    },
  };
  try {
    return await runChainWrite(
      build,
      staged,
      "included",
      signal,
      undefined,
      about
    );
  } catch (error) {
    if (
      signed.txId !== null &&
      error instanceof ChainOperationError &&
      error.reason === "timeout"
    ) {
      throw pending(signed.txId, signed.expiresAt);
    }
    throw declinedOr(error);
  }
}

/**
 * Submits a create-drop request as an entry: finds its decision, asks for
 * the author's consent (`consent`: the wallet signs the terms first, when
 * the wave asks for it), keeps the manifest in the gateway's document
 * store, then sends SUBMISSION_CREATE against the decision read just
 * before the draft.
 */
export async function writeChainEntry(
  config: Config,
  wallet: Hex,
  input: {
    readonly request: ApiCreateDropRequest;
    readonly competitionId: string | null;
    /** The `chain_id` 6529.io's API gives the competition, when it does. */
    readonly competitionChainId?: Hex | null | undefined;
    /**
     * The author's consent; `prompt` runs the wallet's prompt for it, when
     * there is one.
     */
    readonly consent: (
      fields: EntryFields,
      prompt: ChainWalletPrompt
    ) => Promise<EntryConsent | null>;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  },
  signal?: AbortSignal
): Promise<ChainEntryReceipt> {
  input.onStage?.("preparing");
  if (input.request.poll) {
    throw new ChainOperationError(
      "rejected",
      "An entry can't carry a poll on the 6529 Network yet."
    );
  }
  const author = await identityOfWallet(wallet, signal);
  const decision = await resolveEntryDecision(
    {
      waveId: input.request.wave_id,
      competitionId: input.competitionId,
      competitionChainId: input.competitionChainId,
    },
    signal
  );
  assertDecisionOpen(decision);
  if (!isTakingEntries(decision, Date.now())) {
    throw new ChainOperationError(
      "rejected",
      "This decision isn't taking entries right now."
    );
  }
  // The chain refuses an entry outside its rules only in a block, after
  // taking the fee; checking first keeps that from the author. 6529.io's
  // permissions, which the form follows, can lag the chain's groups.
  await assertCanSubmit(decision, author.principalId, signal);
  const fields = entryFieldsOf(input.request);
  const consent = await input
    .consent(fields, stagedPrompt(input.onStage))
    .catch((error: unknown) => {
      throw declinedOr(error);
    });
  const manifest = buildEntryManifest({
    nonceWord: freshDocNonce(),
    decisionId: decision.decisionId,
    waveId: decision.waveId,
    author: author.principalId,
    createdAt: Date.now(),
    fields,
    consent,
  });
  const document = entryManifestDocument(manifest);
  await storeDoc(document.bytes, signal);
  const current = await getCheckedDecision(decision.decisionId, signal);
  assertDecisionOpen(current);
  const receiptOf = (txId: Hex): ChainEntryReceipt => ({
    entryId: createdEntryId(txId),
    txId,
    decisionId: current.decisionId,
    manifestHash: document.manifestHash,
    contentCid: document.contentCid,
  });
  const draft = await sendWalletWrite(
    (actor) =>
      submissionCreate(author.principalId, actor, {
        decisionId: current.decisionId,
        expectedConfigVersion: current.configVersion,
        manifestHash: document.manifestHash,
        contentCid: document.contentCid,
      }),
    walletSigning(config, wallet),
    {
      pending: (txId) =>
        new ChainEntryPendingError(ENTRY_PENDING, receiptOf(txId)),
      onStage: input.onStage,
      signal,
      // The wave, so every page of this browser holds the next entry there.
      about: { scope: input.request.wave_id },
    }
  );
  return receiptOf(draft.txId);
}

/** Withdraws the author's own ACTIVE entry, the one a drop is. */
export async function writeChainWithdrawal(
  config: Config,
  wallet: Hex,
  input: {
    readonly dropId: string;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  },
  signal?: AbortSignal
): Promise<void> {
  input.onStage?.("preparing");
  const author = await identityOfWallet(wallet, signal);
  const entry = await resolveLatestEntry(input.dropId, signal);
  if (lower(entry.author) !== lower(author.principalId)) {
    throw new ChainOperationError(
      "rejected",
      "Only the entry's author can withdraw it."
    );
  }
  if (entry.status !== "active") {
    throw new ChainOperationError(
      "rejected",
      "This entry is no longer in the running, so it can't be withdrawn."
    );
  }
  // The chain takes a withdrawal in any decision but one counting its
  // result (P61 1.16 4.7 check 5).
  if ((await getCheckedDecision(entry.decisionId, signal)).due) {
    throw new ChainOperationError(
      "rejected",
      "This decision is counting its result. Try again in a few minutes."
    );
  }
  await sendWalletWrite(
    (actor) =>
      submissionWithdraw(author.principalId, actor, {
        entryId: entry.entryId,
        expectedVersion: entry.version,
      }),
    walletSigning(config, wallet),
    {
      pending: () => new ChainEntryPendingError(WITHDRAWAL_PENDING, null),
      onStage: input.onStage,
      signal,
      about: { scope: input.dropId },
    }
  );
}

/** What an edit made: the new entry, and the one it replaced. */
export interface ChainEntryEditReceipt extends ChainEntryReceipt {
  /** The entry the edit replaced, which is now edited. */
  readonly replacedEntryId: Hex;
}

export const EDIT_PENDING =
  "Your edit was sent to the 6529 Network but isn't in a block yet. It may still land, so check in a few minutes before you edit it again.";
export const EDIT_IN_DESKTOP =
  "Editing an entry doesn't work in 6529 Desktop. Nothing was signed. Open this entry on 6529.io in your web browser to edit it.";
const EDIT_NOT_AUTHOR = "Only the entry's author can edit it.";
const EDIT_NOT_NATIVE =
  "This entry was brought over from 6529.io, so it can't be edited.";
const EDIT_NOT_ACTIVE =
  "This entry is no longer in the running, so it can't be edited.";
const EDIT_WINDOW_OVER =
  "The 15 minutes to edit this entry are over, so it can't be edited any more.";
const EDIT_NOT_TAKING =
  "This decision isn't taking entries right now, so its entries can't be edited.";
export const EDIT_RESULT_SOON =
  "This decision is about to count its result, so its entries can't be edited now. Try again in a few minutes.";
// A draft the gateway made to stay valid past the 15 minutes.
const EDIT_DRAFT_TOO_LATE =
  "Something went wrong preparing your edit. Nothing was signed. Try again.";
const EDIT_STALE =
  "This entry changed since you opened it. Nothing was signed. Reload the page to edit its latest version.";

/**
 * Throws, naming the chain's STALE_VERSION, unless `entry`, the latest
 * version now, is the one the form was filled from: another edit since,
 * from this tab or any other, would be undone by content built on the
 * older one. Nothing is signed.
 */
export function assertOpenedOn(entry: ChainEntry, openedOn: Hex): void {
  if (lower(entry.entryId) !== lower(openedOn)) {
    throw new ChainOperationError("rejected", EDIT_STALE, "STALE_VERSION");
  }
}

/**
 * Throws unless the decision takes entries now. Checked before the
 * consent, and again just before the draft, since its period can end
 * while the author consents. Nothing is signed.
 */
function assertTakingEdits(decision: ChainDecision, nowMs: number): void {
  if (!isTakingEntries(decision, nowMs)) {
    throw new ChainOperationError("rejected", EDIT_NOT_TAKING);
  }
}

/**
 * Throws, naming the chain's RESULT_PENDING, within a minute of a counted
 * decision's next result time: from that time the chain refuses an edit
 * and still takes its fee. Checked before the consent, so the author
 * consents to nothing that won't be sent, and again just before the
 * draft. Nothing is signed.
 */
function assertNoResultSoon(decision: ChainDecision, nowMs: number): void {
  if (isResultDueSoon(decision, nowMs)) {
    throw new ChainOperationError(
      "rejected",
      EDIT_RESULT_SOON,
      "RESULT_PENDING"
    );
  }
}

/**
 * Throws a short message unless the author may still edit the entry now
 * (SUBMISSION_EDIT checks 2 and 4, and 10 by this page's clock), named as
 * the chain would name its refusal, so a form words and closes it the same
 * way. Nothing is signed.
 */
function assertEntryEditable(
  entry: ChainEntry,
  author: Hex,
  nowMs: number
): void {
  if (lower(entry.author) !== lower(author)) {
    throw new ChainOperationError(
      "rejected",
      EDIT_NOT_AUTHOR,
      "NOT_AUTHORIZED_FOR_OBJECT"
    );
  }
  if (entry.status !== "active") {
    throw new ChainOperationError(
      "rejected",
      EDIT_NOT_ACTIVE,
      "ENTRY_NOT_ACTIVE"
    );
  }
  if (entry.origin !== "native") {
    // An imported entry's first submission is days before rule version 16.
    throw new ChainOperationError(
      "rejected",
      EDIT_NOT_NATIVE,
      "EDIT_WINDOW_CLOSED"
    );
  }
  if (!isEditWindowOpen(entry.createdMs, nowMs)) {
    throw new ChainOperationError(
      "rejected",
      EDIT_WINDOW_OVER,
      "EDIT_WINDOW_CLOSED"
    );
  }
}

/**
 * The wallet's signer, which signs only a draft that expires by the
 * window's end: a gateway that drafts a later expiresAt gets no signature,
 * and nor does a draft whose expiresAt has already come.
 */
function signingUntil(signing: ChainSigning, endMs: number): ChainSigning {
  return {
    actor: signing.actor,
    signer: {
      keyType: signing.signer.keyType,
      sign: async (draft) => {
        const expiresAt = draftExpiresAt(draft);
        if (
          expiresAt === null ||
          expiresAt > endMs ||
          expiresAt <= Date.now()
        ) {
          throw new ChainOperationError("draft_mismatch", EDIT_DRAFT_TOO_LATE);
        }
        return signing.signer.sign(draft);
      },
    },
  };
}

/**
 * Edits the author's own entry, the one a drop is, with a create-drop
 * request's new content (rule version 16). The new content takes the steps
 * an entry takes: the author's consent, the manifest kept in the gateway's
 * document store. Then the connected wallet signs SUBMISSION_EDIT against
 * the latest version of the entry, read just before the draft (a drop keeps
 * its first version's id across edits), with an expiresAt no
 * later than the edit window's end, nor than a counted decision's next
 * result time, and nothing signed within a minute of that time. Never a
 * session key: the chain refuses
 * an edit from one. In 6529 Desktop, whose wallet doesn't sign an edit,
 * it stops before anything is read or signed. It signs nothing once a
 * version other than `openedOn` is the latest, before the consent, just
 * before the draft, and once the draft is back, before the wallet opens:
 * the latest version, its version number, the window and the result time
 * are read and checked again then, and a draft whose expiresAt has come
 * is not signed.
 */
export async function writeChainEntryEdit(
  config: Config,
  wallet: Hex,
  input: {
    readonly dropId: string;
    /**
     * The version the form was filled from: the latest when the author
     * opened it.
     */
    readonly openedOn: Hex;
    readonly request: ApiCreateDropRequest;
    readonly consent: (
      fields: EntryFields,
      prompt: ChainWalletPrompt
    ) => Promise<EntryConsent | null>;
    /** The wallet signs through 6529 Desktop's browser forwarding. */
    readonly inDesktop?: boolean | undefined;
    readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  },
  signal?: AbortSignal
): Promise<ChainEntryEditReceipt> {
  input.onStage?.("preparing");
  if (input.inDesktop === true) {
    throw new ChainOperationError("rejected", EDIT_IN_DESKTOP);
  }
  if (input.request.poll) {
    throw new ChainOperationError(
      "rejected",
      "An entry can't carry a poll on the 6529 Network yet."
    );
  }
  const author = await identityOfWallet(wallet, signal);
  const entry = await resolveLatestEntry(input.dropId, signal);
  assertOpenedOn(entry, input.openedOn);
  assertEntryEditable(entry, author.principalId, Date.now());
  const decision = await getCheckedDecision(entry.decisionId, signal);
  assertDecisionOpen(decision);
  assertTakingEdits(decision, Date.now());
  assertNoResultSoon(decision, Date.now());
  // An edit is a new submission: the author must still be in the group
  // that may enter. It counts no entry limit, since no count moves.
  await assertInSubmitGroup(decision, author.principalId, signal);
  const fields = entryFieldsOf(input.request);
  const consent = await input
    .consent(fields, stagedPrompt(input.onStage))
    .catch((error: unknown) => {
      throw declinedOr(error);
    });
  const manifest = buildEntryManifest({
    nonceWord: freshDocNonce(),
    decisionId: decision.decisionId,
    waveId: decision.waveId,
    author: author.principalId,
    createdAt: Date.now(),
    fields,
    consent,
  });
  const document = entryManifestDocument(manifest);
  await storeDoc(document.bytes, signal);
  // The latest version, and its version, are read just before the draft: an
  // edit from another tab or device since moves them, and then nothing is
  // signed.
  const current = await resolveLatestEntry(input.dropId, signal);
  assertOpenedOn(current, input.openedOn);
  assertEntryEditable(current, author.principalId, Date.now());
  const windowEndMs = editExpiresAt(current.createdMs);
  if (windowEndMs === null) {
    throw new ChainOperationError(
      "rejected",
      EDIT_WINDOW_OVER,
      "EDIT_WINDOW_CLOSED"
    );
  }
  // The decision's period can end, and its result time come near, while
  // the author consents. From a counted decision's result time the chain
  // refuses an edit and takes its fee: none is signed this close to it,
  // and none can go into a block from then.
  assertTakingEdits(decision, Date.now());
  assertNoResultSoon(decision, Date.now());
  const dueAt = resultDueAt(decision);
  const endMs = dueAt === null ? windowEndMs : Math.min(windowEndMs, dueAt);
  // Read and checked again once the draft is back, before the wallet opens:
  // an edit from elsewhere can land, the 15 minutes end, or the result time
  // come near while the draft is made. Nothing is signed then.
  const beforeWallet = async (): Promise<void> => {
    const latest = await resolveLatestEntry(input.dropId, signal);
    assertOpenedOn(latest, input.openedOn);
    if (latest.version !== current.version) {
      throw new ChainOperationError("rejected", EDIT_STALE, "STALE_VERSION");
    }
    assertEntryEditable(latest, author.principalId, Date.now());
    assertTakingEdits(decision, Date.now());
    assertNoResultSoon(decision, Date.now());
  };
  const receiptOf = (txId: Hex): ChainEntryEditReceipt => ({
    entryId: createdEntryId(txId),
    replacedEntryId: current.entryId,
    txId,
    decisionId: decision.decisionId,
    manifestHash: document.manifestHash,
    contentCid: document.contentCid,
  });
  const draft = await sendWalletWrite(
    (actor) => {
      const operation = submissionEdit(author.principalId, actor, {
        entryId: current.entryId,
        expectedVersion: current.version,
        manifestHash: document.manifestHash,
        contentCid: document.contentCid,
      });
      return {
        ...operation,
        request: { ...operation.request, expiresAt: endMs },
      };
    },
    signingUntil(walletSigning(config, wallet), endMs),
    {
      pending: (txId) =>
        new ChainEntryPendingError(EDIT_PENDING, receiptOf(txId)),
      onStage: input.onStage,
      beforeSign: beforeWallet,
      signal,
      // The wave, as an entry: every page of this browser holds it there.
      about: { scope: input.request.wave_id },
    }
  );
  return receiptOf(draft.txId);
}
