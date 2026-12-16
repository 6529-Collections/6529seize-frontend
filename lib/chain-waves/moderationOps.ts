import type { Hex } from "viem";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { chainOperation, type ChainOperationRequest } from "./ops";

/**
 * Moderation on the 6529 Network: MODERATION_DECIDE (0x0504), rule version
 * 7, which disqualifies entries of a wave. It is signed by a bound wallet
 * of a wave manager or of a holder of a live MODERATOR grant in the wave:
 * the chain takes it from no session key. Its body names the wave's policy
 * version and each entry's version, and the chain takes every subject or
 * none. A disqualified entry leaves ACTIVE for good; its votes are released
 * by each voter's next vote change. Field names follow chain-tx `schema.rs`.
 */

/** `action` 1, DISQUALIFY: the only action the chain takes (2 to 4 are reserved). */
const DISQUALIFY = 1;

/** The most subjects one MODERATION_DECIDE names. */
export const MAX_MODERATION_SUBJECTS = 16;

/** An entry and the version of it the moderator decided on. */
export interface ModerationSubject {
  readonly entryId: Hex;
  readonly version: number;
}

const CHAIN_WORD = /^0x[0-9a-f]{64}$/i;
const ZERO_WORD = /^0x0{64}$/i;

const word = (value: Hex): Hex => value.toLowerCase() as Hex;

const nonZeroWord = (value: Hex, field: string): Hex => {
  if (!CHAIN_WORD.test(value) || ZERO_WORD.test(value)) {
    throw new RangeError(`${field} is not a non-zero 32-byte word`);
  }
  return word(value);
};

const version = (value: number, field: string): number => {
  if (!Number.isInteger(value) || value < 1 || value > 0xffffffff) {
    throw new RangeError(`${field} is out of range`);
  }
  return value;
};

interface SubjectRef {
  readonly subjectId: Hex;
  readonly version: number;
}

const byId = (a: SubjectRef, b: SubjectRef): number => {
  if (a.subjectId === b.subjectId) {
    return 0;
  }
  return a.subjectId < b.subjectId ? -1 : 1;
};

/**
 * The subjects as the body's set: each entry once, ascending by entry id.
 * A CE set must be strictly ascending by its encoded bytes, and EIP-712
 * hashes an array in the order given, so the signed order is the sorted
 * one. A SubjectRef encodes as its 32-byte id then its 4-byte version, so
 * for distinct ids the id's lowercase hex alone gives that order.
 */
function subjectSet(subjects: readonly ModerationSubject[]): SubjectRef[] {
  if (subjects.length === 0 || subjects.length > MAX_MODERATION_SUBJECTS) {
    throw new RangeError(
      `subjects must hold 1 to ${MAX_MODERATION_SUBJECTS} entries; got ${subjects.length}`
    );
  }
  const refs = subjects
    .map((subject, index) => ({
      subjectId: nonZeroWord(subject.entryId, `subjects[${index}].entryId`),
      version: version(subject.version, `subjects[${index}].version`),
    }))
    .sort(byId);
  refs.forEach((ref, index) => {
    if (index > 0 && ref.subjectId === refs[index - 1]?.subjectId) {
      throw new RangeError(`subjects names ${ref.subjectId} twice`);
    }
  });
  return refs;
}

/**
 * MODERATION_DECIDE disqualifying `subjects`, entries of the wave, against
 * the wave's `policyVersion`. `reasonHash` commits to the moderator's
 * reason document (docClass 4, docs.ts). `until` is 0: a disqualification
 * doesn't end.
 */
export const moderationDisqualify = (
  principal: Hex,
  actor: ChainActor,
  input: {
    readonly waveId: Hex;
    readonly policyVersion: number;
    readonly subjects: readonly ModerationSubject[];
    readonly reasonHash: Hex;
  }
): ChainOperationRequest =>
  chainOperation("MODERATION_DECIDE", "ModerationDecide", principal, actor, {
    waveId: nonZeroWord(input.waveId, "waveId"),
    policyVersion: version(input.policyVersion, "policyVersion"),
    action: DISQUALIFY,
    subjects: subjectSet(input.subjects),
    reasonHash: nonZeroWord(input.reasonHash, "reasonHash"),
    until: "0",
  });
