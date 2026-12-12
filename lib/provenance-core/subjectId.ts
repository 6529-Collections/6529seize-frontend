// Copied from 6529-Collections/6529-provenance-app src/subjectId.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { keccak256, toBytes, type Hex } from "viem";

// profile/docs/subject-ids.md: the rules that make a preimage split one way only.
const NS = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const RECORD_TYPE = /^[A-Z][A-Z0-9_]*$/;
const LOCAL_ID = /^[!-~]+$/;

/** ASCII lowercase: A to Z become a to z and no other character changes (rule 2 of the profile). */
const asciiLower = (text: string): string => text.replace(/[A-Z]+/g, (run) => run.toLowerCase());

/**
 * The text a profile subject ID is the keccak256 of: `<ns>.subject.<record type>.v1:<local ID>`, with
 * the record type in ASCII lowercase. A records file's `subject` field takes this text.
 */
export function profileSubjectPreimage(ns: string, recordType: string, localId: string): string {
  return `${ns}.subject.${asciiLower(recordType)}.v1:${localId}`;
}

/**
 * The subject ID of a profile subject: keccak256 of the UTF-8 bytes of `profileSubjectPreimage`. It
 * hashes whatever it is given; `profileSubjectProblem` says whether the three parts follow the
 * profile's rules.
 */
export function profileSubjectId(ns: string, recordType: string, localId: string): Hex {
  return keccak256(toBytes(profileSubjectPreimage(ns, recordType, localId)));
}

/**
 * Why a namespace, record type and local ID break the profile's subject-ID rules, or undefined when
 * they follow them: `ns` is lowercase letters, digits, dots and hyphens, at most 64 characters, with
 * no label `subject` after the first; the record type matches `^[A-Z][A-Z0-9_]*$`, at most 128
 * characters; the local ID is 1 to 200 printable ASCII characters without spaces. Under these rules
 * two different triples never give the same preimage.
 */
export function profileSubjectProblem(ns: string, recordType: string, localId: string): string | undefined {
  if (ns.length > 64 || !NS.test(ns))
    return `The namespace ${JSON.stringify(ns)} is not 1 to 64 lowercase letters, digits, dots and hyphens in dot-separated labels.`;
  if (ns.split(".").slice(1).includes("subject"))
    return `The namespace ${JSON.stringify(ns)} has the label "subject" after its first.`;
  if (recordType.length > 128 || !RECORD_TYPE.test(recordType))
    return `The record type ${JSON.stringify(recordType)} does not match ^[A-Z][A-Z0-9_]*$ within 128 characters.`;
  if (localId.length > 200 || !LOCAL_ID.test(localId))
    return `The local ID ${JSON.stringify(localId)} is not 1 to 200 printable ASCII characters without spaces.`;
  return undefined;
}

/**
 * Whether a payload's subject derives to the subject ID the registry stores it under. A payload
 * published under another subject does not conform to the profile, so no export maps it: it could
 * otherwise stand in for the record whose subject it claims. A payload without a well-formed
 * subject derives to nothing, so one malformed record is left out rather than stopping an export.
 * Well-formed is `profileSubjectProblem`'s rules: without them two triples can build one preimage,
 * such as record types `PRV_Entity` and `PRV_ENTITY`.
 */
export function subjectDerives(subject: unknown, recordType: unknown, subjectId: string): boolean {
  if (!subjectHashMatches(subject, recordType, subjectId)) return false;
  const { ns, local_id: localId } = subject as { ns: string; local_id: string };
  return profileSubjectProblem(ns, recordType as string, localId) === undefined;
}

/**
 * Whether a payload's subject hashes to the subject ID it was published under, whatever
 * `profileSubjectProblem` says of it. A rule that must count every record that may apply, such as
 * a takedown that stops a licence or a work that holds back a token's link, reads this: a record
 * published under a subject it hashes to still says that it exists. A mapping reads
 * `subjectDerives`.
 */
export function subjectHashMatches(subject: unknown, recordType: unknown, subjectId: string): boolean {
  if (subject === null || typeof subject !== "object" || typeof recordType !== "string") return false;
  const { ns, local_id: localId } = subject as { ns?: unknown; local_id?: unknown };
  if (typeof ns !== "string" || typeof localId !== "string") return false;
  return profileSubjectId(ns, recordType, localId).toLowerCase() === subjectId.toLowerCase();
}
