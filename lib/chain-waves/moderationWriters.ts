import type { Hex } from "viem";
import type { Config } from "wagmi";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  DocClass,
  docBytes,
  docCid,
  docCommitment,
  freshDocNonce,
  storeDoc,
} from "./docs";
import { getCheckedDecision, resolveLatestEntry } from "./entryGateway";
import { sendWalletWrite, type ChainEntryStage } from "./entryWriters";
import { wavesGateway, type ChainDecision } from "./gateway";
import { moderationDisqualify, type ModerationSubject } from "./moderationOps";
import { identityOfWallet, walletSigning } from "./signing";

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
  "This decision is counting its result. Try again in a few minutes.";
const DISQUALIFY_PENDING =
  "The disqualification was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you try again.";

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

const lower = (value: string): string => value.toLowerCase();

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
 * decision counting a result, a wave not OPEN, or a signer who is neither
 * a manager nor a moderator of the wave. One entry an action; the
 * operation itself takes up to 16 (moderationOps.ts). In 6529 Desktop,
 * whose wallet forwarding doesn't list the operation, it stops before
 * anything is read or signed.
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
  const moderator = await identityOfWallet(wallet, signal);
  const entry = await resolveLatestEntry(input.dropId, signal);
  if (entry.status !== "active") {
    refuse(NOT_ACTIVE);
  }
  const decision = await getCheckedDecision(entry.decisionId, signal);
  if (isCounting(decision)) {
    refuse(COUNTING);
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
  const sent = await sendWalletWrite(
    (actor) =>
      moderationDisqualify(moderator.principalId, actor, {
        waveId: wave.waveId,
        policyVersion: wave.policyVersion,
        subjects,
        reasonHash: document.reasonHash,
      }),
    walletSigning(config, wallet),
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
