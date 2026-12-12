import type { Hex } from "viem";
import type { Config } from "wagmi";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  DocClass,
  docBytes,
  docCid,
  docCommitment,
  freshDocNonce,
  storeDoc,
} from "./docs";
import { isResultDueSoon, resultDueAt } from "./entryEdit";
import { getCheckedDecision, resolveLatestEntry } from "./entryGateway";
import { sendWalletWrite, type ChainEntryStage } from "./entryWriters";
import { wavesGateway, type ChainDecision } from "./gateway";
import { moderationDisqualify, type ModerationSubject } from "./moderationOps";
import {
  assertGatewayReady,
  identityOfWallet,
  walletSigning,
  type ChainSigning,
} from "./signing";

/**
 * Disqualifying an entry on the 6529 Network: MODERATION_DECIDE, signed by
 * the connected wallet of a wave manager or moderator. It checks what the
 * chain would refuse before anything is signed, since a refusal in a block
 * still takes its fee. It keeps the moderator's reason in the gateway's
 * document store before the wallet signs, as an entry keeps its manifest,
 * and returns once a block holds it; its block is then followed until
 * final (inBlockWatch.ts).
 */

/** The longest reason the dialog takes, in UTF-16 code units. */
export const MAX_REASON_LENGTH = 500;

const IN_DESKTOP =
  "Disqualifying an entry doesn't work in 6529 Desktop yet. Nothing was signed. Open this entry on 6529.io in your web browser to do it.";
const NO_REASON = "Write the reason for the disqualification.";
const LONG_REASON = `The reason can be at most ${MAX_REASON_LENGTH} characters.`;
const NOT_MODERATOR =
  "Only a wave manager or moderator can disqualify an entry here.";
const NO_WAVE = "This wave isn't on the 6529 Network.";
const OTHER_OBJECT =
  "The 6529 Network gateway answered for a different object. Nothing was signed.";
const WAVE_CLOSED =
  "This wave is closed, so its entries can't be disqualified.";
const NOT_ACTIVE =
  "This entry is no longer in the running, so it can't be disqualified.";
const COUNTING =
  "This decision's result hasn't been counted yet, so this can't change until it is.";
const RESULT_SOON =
  "This decision counts its next result in less than a minute, too soon for a disqualification to reach a block before it. Nothing was signed. Try again after that result is counted.";
const LATE_DRAFT =
  "The 6529 Network gateway drafted this disqualification to expire later than the page asked. Nothing was signed. Try again.";
const DISQUALIFY_PENDING =
  "The disqualification was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you try again.";

/**
 * The refusal for an entry whose decision has a result waiting to be
 * counted (RESULT_PENDING), with that decision, so the dialog can offer
 * to count it. Nothing was signed.
 */
export class ChainResultPendingError extends ChainOperationError {
  constructor(readonly decisionId: Hex) {
    super("rejected", COUNTING, "RESULT_PENDING");
    this.name = "ChainResultPendingError";
  }
}

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

const lower = (value: string): string => value.toLowerCase();

/**
 * The gateway drafts a write to expire an hour after its own time when it
 * is given no expiresAt (chain-api `VALID_MS`).
 */
const DRAFT_VALID_MS = 3_600_000;

/**
 * The moderator's reason, version 1: the document a MODERATION_DECIDE's
 * `reasonHash` commits to (docClass 4). Canonical JSON and a newline, as
 * every waves document (docs.ts), kept in the gateway's document store by
 * its CID. Fields:
 *   v          1
 *   kind       "moderation"
 *   nonce      the fresh 128-bit nonce, 0x and 32 hex digits; the
 *              commitment takes it followed by 16 zero bytes
 *   wave       the chain waveId
 *   action     "disqualify"
 *   subjects   [{ entry, version }], the entries the transaction names
 *   moderator  the signer's principalId (the transaction's principal)
 *   reason     the moderator's words
 *   created_at when the moderator's browser made the document, ms
 * The document carries its nonce, so anyone holding it can check the
 * commitment against the chain's Moderation record.
 */
export function moderationReasonDocument(input: {
  readonly nonceWord: Hex;
  readonly waveId: Hex;
  readonly subjects: readonly ModerationSubject[];
  readonly moderator: Hex;
  readonly reason: string;
  readonly createdAt: number;
}): {
  readonly bytes: Uint8Array;
  readonly cid: Hex;
  readonly reasonHash: Hex;
} {
  const bytes = docBytes({
    v: 1,
    kind: "moderation",
    nonce: lower(input.nonceWord.slice(0, 34)),
    wave: lower(input.waveId),
    action: "disqualify",
    subjects: input.subjects.map((subject) => ({
      entry: lower(subject.entryId),
      version: subject.version,
    })),
    moderator: lower(input.moderator),
    reason: input.reason,
    created_at: input.createdAt,
  });
  return {
    bytes,
    cid: docCid(bytes),
    reasonHash: docCommitment(
      DocClass.MODERATION_REASON,
      input.nonceWord,
      bytes
    ),
  };
}

/** The reason as the document keeps it: trimmed, not empty, not too long. */
function checkedReason(reason: string): string {
  const trimmed = reason.trim();
  if (trimmed === "") {
    return refuse(NO_REASON);
  }
  if (trimmed.length > MAX_REASON_LENGTH) {
    return refuse(LONG_REASON);
  }
  return trimmed;
}

/**
 * Whether the chain refuses to disqualify the decision's entries now: a
 * result is due, or the decision was archived while one was and is still
 * counting it (SETTLING). Both are RESULT_PENDING in a block.
 */
const isCounting = (decision: ChainDecision): boolean =>
  decision.due || (decision.phase !== undefined && decision.phase !== "open");

/**
 * Whether a published decision counts its next result within a minute of
 * `nowMs` (entryEdit.ts's RESULT_MARGIN_MS). From that time until the
 * result is counted the chain refuses a disqualification in a block
 * (RESULT_PENDING) and still takes its fee. An ENDED decision counts no
 * more results, and an ARCHIVED one none after its last count, which
 * isCounting covers.
 */
const resultSoon = (decision: ChainDecision, nowMs: number): boolean =>
  decision.status === "published" && isResultDueSoon(decision, nowMs);

/**
 * The expiresAt a disqualification drafted at `nowMs` carries: a published
 * decision's next result time, or the gateway's usual hour when that ends
 * first. Like an entry edit's draft, it always carries its own expiry,
 * capped at the result time. The chain checks that the decision isn't due
 * at its block's time. A draft the gateway gives its own hour, counted
 * from its own clock, can land after the result time, and the chain then
 * refuses it and keeps its fee. A block holds a draft only before its
 * expiry, so this one can't land after the result time, whatever either
 * clock says. resultSoon has already refused one with less than a minute
 * left. Null when the decision has no result time, or counts no more
 * results: an ENDED one counts none, and an ARCHIVED one none after its
 * last count, which isCounting refuses until it ends. Either way its
 * stale result time limits nothing.
 */
function disqualifyExpiresAt(
  decision: ChainDecision,
  nowMs: number
): number | null {
  if (decision.status !== "published") {
    return null;
  }
  const dueAt = resultDueAt(decision);
  if (dueAt === null) {
    return null;
  }
  return Math.min(dueAt, nowMs + DRAFT_VALID_MS);
}

/**
 * The wallet's signing, refusing a draft that expires after `latestMs`
 * before the wallet is asked.
 */
const expiringBy = (signing: ChainSigning, latestMs: number): ChainSigning => ({
  ...signing,
  signer: {
    ...signing.signer,
    sign: async (draft) => {
      const expiresAt = draftExpiresAt(draft);
      if (expiresAt === null || expiresAt > latestMs) {
        refuse(LATE_DRAFT);
      }
      return signing.signer.sign(draft);
    },
  },
});

interface ChainDisqualifyInput {
  /** The drop the entry is, by 6529.io's id: its latest version is read. */
  readonly dropId: string;
  /** The moderator's reason, which the reason document keeps. */
  readonly reason: string;
  /** The wallet signs through 6529 Desktop's browser forwarding. */
  readonly inDesktop?: boolean | undefined;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
}

/** A disqualification a block holds. */
interface ChainDisqualifyReceipt {
  readonly entryId: Hex;
  readonly txId: Hex;
  /** Where the gateway's document store keeps the reason. */
  readonly reasonCid: Hex;
}

/**
 * Disqualifies the entry a drop is, its latest version, as the connected
 * wallet's identity. Before the wallet prompt it reads the entry, its
 * decision, its wave and the identity's rights there at the head, and
 * refuses what MODERATION_DECIDE's checks would: an entry not ACTIVE, a
 * decision counting a result or due to count one within a minute, a wave
 * not OPEN, or a signer who is neither a manager nor a moderator of the
 * wave. For a published decision with a result time, the draft expires
 * at that time or after the gateway's usual hour, whichever comes first
 * (disqualifyExpiresAt), and a later drafted expiry is refused before the
 * wallet signs. One entry an action; the operation itself takes up to 16
 * (moderationOps.ts). In 6529 Desktop, whose wallet forwarding doesn't
 * list the operation, it stops before anything is read or signed.
 */
export async function disqualifyChainEntry(
  config: Config,
  wallet: Hex,
  input: ChainDisqualifyInput,
  signal?: AbortSignal
): Promise<ChainDisqualifyReceipt> {
  input.onStage?.("preparing");
  if (input.inDesktop === true) {
    refuse(IN_DESKTOP);
  }
  const reason = checkedReason(input.reason);
  // Before any read, and before the reason document is stored.
  await assertGatewayReady(signal);
  const moderator = await identityOfWallet(wallet, signal);
  const entry = await resolveLatestEntry(input.dropId, signal);
  if (entry.status !== "active") {
    refuse(NOT_ACTIVE);
  }
  const decision = await getCheckedDecision(entry.decisionId, signal);
  if (isCounting(decision)) {
    throw new ChainResultPendingError(decision.decisionId);
  }
  // The chain checks the result time at the block's time, not the head's.
  if (resultSoon(decision, Date.now())) {
    refuse(RESULT_SOON);
  }
  const wave = await wavesGateway.getWave(decision.waveId, signal);
  if (wave === null) {
    return refuse(NO_WAVE);
  }
  if (lower(wave.waveId) !== lower(decision.waveId)) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  if (wave.status !== "open") {
    refuse(WAVE_CLOSED);
  }
  const rights = await wavesGateway.getWaveRights(
    wave.waveId,
    moderator.principalId,
    signal
  );
  // A gateway that doesn't name moderators still names managers, who are
  // moderators too.
  if ((rights?.isModerator ?? rights?.isManager) !== true) {
    refuse(NOT_MODERATOR);
  }
  const subjects: readonly ModerationSubject[] = [
    { entryId: entry.entryId, version: entry.version },
  ];
  const document = moderationReasonDocument({
    nonceWord: freshDocNonce(),
    waveId: wave.waveId,
    subjects,
    moderator: moderator.principalId,
    reason,
    createdAt: Date.now(),
  });
  await storeDoc(document.bytes, signal);
  // The reads and the store take time: the result time is checked again.
  const now = Date.now();
  if (resultSoon(decision, now)) {
    refuse(RESULT_SOON);
  }
  const expiresAt = disqualifyExpiresAt(decision, now);
  const signing = walletSigning(config, wallet);
  const sent = await sendWalletWrite(
    (actor) => {
      const operation = moderationDisqualify(moderator.principalId, actor, {
        waveId: wave.waveId,
        policyVersion: wave.policyVersion,
        subjects,
        reasonHash: document.reasonHash,
      });
      return expiresAt === null
        ? operation
        : { ...operation, request: { ...operation.request, expiresAt } };
    },
    expiresAt === null ? signing : expiringBy(signing, expiresAt),
    {
      pending: () => new ChainOperationError("timeout", DISQUALIFY_PENDING),
      onStage: input.onStage,
      signal,
      about: { scope: input.dropId },
    }
  );
  return {
    entryId: entry.entryId,
    txId: sent.txId,
    reasonCid: document.cid,
  };
}
