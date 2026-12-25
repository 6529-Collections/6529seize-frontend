import type { Hex } from "viem";
import { objectId } from "@/lib/chain/codec/ids";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { DocClass, docBytes, docCid, docCommitment } from "./docs";
import { LegacyObjectKind } from "./ids";
import { chainOperation, type ChainOperationRequest } from "./ops";

/**
 * POLL_CREATE (0x0607, rule version 7; P61 1.16), a wave manager's new
 * poll. The chain keeps only `optionsHash`: the commitment to the poll
 * document (class 11), which holds the question and choices and is kept in
 * the gateway's document store by its CID. The chain checks, before a
 * block: `optionCount` 2 to 32, `maxChoices` 1 to `optionCount`,
 * `closeTime` at or after the header's expiresAt and at most 30 days after
 * it, `minTdh` and `snapshotDay` at least 1. In a block: the wave is open,
 * the signer manages it, `snapshotDay` is the day in force and the wave
 * has fewer than 16 open polls. The wallet signs it; no session key does.
 */

export const MIN_POLL_OPTIONS = 2;
/** A ballot's selection is a uint32: one bit a choice. */
export const MAX_POLL_OPTIONS = 32;
/** The longest choice 6529.io shows, in UTF-16 code units. */
export const MAX_POLL_OPTION_LENGTH = 500;
/** The latest a poll can close, after its draft's expiry. */
export const MAX_POLL_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
/** Open polls a wave holds at most. */
export const MAX_OPEN_POLLS = 16;
/** The largest poll document 6529.io's mirror reads, in bytes. */
export const MAX_POLL_DOCUMENT_BYTES = 256 * 1024;
/**
 * The least TDH a ballot's identity needs. 6529.io's polls ask for none;
 * the chain asks for at least 1, so every identity with TDH on the poll's
 * day can answer.
 */
export const POLL_MIN_TDH = 1n;

interface PollCreateBody {
  readonly waveId: Hex;
  readonly optionsHash: Hex;
  readonly optionCount: number;
  readonly maxChoices: number;
  /** ms */
  readonly closeTime: number;
  readonly minTdh: bigint;
  readonly onlyPosters: boolean;
  readonly snapshotDay: number;
}

const lower = (value: string): Hex => value.toLowerCase() as Hex;

/**
 * The chat message's metadata naming its poll on the 6529 Network: the
 * poll id and the poll document's CID, lowercase. 6529.io's API takes them
 * only on a new chat message in a wave that moved, never shows them, and
 * links the poll to the message once the document's author wrote it.
 */
export const CHAIN_POLL_METADATA_KEY = "chain_poll";
export const CHAIN_POLL_DOCUMENT_METADATA_KEY = "chain_poll_document";

/** POLL_CREATE's draft request, for the wallet that signs it. */
export const pollCreate = (
  principal: Hex,
  actor: ChainActor,
  body: PollCreateBody
): ChainOperationRequest =>
  chainOperation("POLL_CREATE", "PollCreate", principal, actor, {
    waveId: lower(body.waveId),
    optionsHash: lower(body.optionsHash),
    optionCount: body.optionCount,
    maxChoices: body.maxChoices,
    closeTime: body.closeTime.toString(),
    minTdh: body.minTdh.toString(),
    onlyPosters: body.onlyPosters,
    snapshotDay: body.snapshotDay,
  });

/** The poll a POLL_CREATE makes: ObjectId(txId, 0, POLL). */
export const createdPollId = (txId: Hex): Hex =>
  objectId(txId, 0, LegacyObjectKind.POLL);

/** A ballot may pick every choice of a poll that takes many, else one. */
export const pollMaxChoices = (
  optionCount: number,
  multichoice: boolean
): number => (multichoice ? optionCount : 1);

/**
 * The poll document, version 1: what a POLL_CREATE's `optionsHash`
 * commits to (docClass 11). Canonical JSON and a newline, as every waves
 * document (docs.ts), kept in the gateway's document store by its CID.
 * 6529.io shows the poll once its chat message names the poll and this
 * document, and only when the document's author wrote the message.
 * Fields:
 *   v           1
 *   kind        "poll"
 *   nonce       the fresh 128-bit nonce, 0x and 32 hex digits; the
 *               commitment takes it followed by 16 zero bytes
 *   wave        the chain waveId
 *   author      the signer's principalId (the transaction's principal)
 *   question    the message's text the poll asks
 *   options     the choices, in order, each trimmed and different
 *   multichoice whether a ballot may pick more than one
 *   anonymous   whether 6529.io hides who answered (the chain doesn't)
 *   created_at  when the author's browser made the document, ms
 */
export function pollDocument(input: {
  readonly nonceWord: Hex;
  readonly waveId: Hex;
  readonly author: Hex;
  readonly question: string;
  readonly options: readonly string[];
  readonly multichoice: boolean;
  readonly anonymous: boolean;
  readonly createdAt: number;
}): {
  readonly bytes: Uint8Array;
  readonly cid: Hex;
  readonly optionsHash: Hex;
} {
  const nonce = lower(input.nonceWord.slice(0, 34));
  const bytes = docBytes({
    v: 1,
    kind: "poll",
    nonce,
    wave: lower(input.waveId),
    author: lower(input.author),
    question: input.question,
    options: [...input.options],
    multichoice: input.multichoice,
    anonymous: input.anonymous,
    created_at: input.createdAt,
  });
  return {
    bytes,
    cid: docCid(bytes),
    // The word 6529.io's mirror rebuilds from the nonce the document
    // keeps, whatever the low half of the word given.
    optionsHash: docCommitment(
      DocClass.POLL,
      `${nonce}${"00".repeat(16)}`,
      bytes
    ),
  };
}
