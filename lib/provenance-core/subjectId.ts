// Copied from 6529-Collections/6529-provenance-app src/subjectId.ts at commit 882ffcf48c29b939504b98b539a93047174541db.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
import { keccak256, toBytes, type Hex } from "viem";

/** The subject ID of a profile subject: keccak256 of `<ns>.subject.<record type>.v1:<local ID>`. */
export function profileSubjectId(ns: string, recordType: string, localId: string): Hex {
  return keccak256(toBytes(`${ns}.subject.${recordType.toLowerCase()}.v1:${localId}`));
}

/**
 * Whether a payload's subject derives to the subject ID the registry stores it under. A payload
 * published under another subject does not conform to the profile, so no export maps it: it could
 * otherwise stand in for the record whose subject it claims. A payload without a well-formed
 * subject derives to nothing, so one malformed record is left out rather than stopping an export.
 */
export function subjectDerives(subject: unknown, recordType: unknown, subjectId: string): boolean {
  if (subject === null || typeof subject !== "object" || typeof recordType !== "string") return false;
  const { ns, local_id: localId } = subject as { ns?: unknown; local_id?: unknown };
  if (typeof ns !== "string" || typeof localId !== "string") return false;
  return profileSubjectId(ns, recordType, localId).toLowerCase() === subjectId.toLowerCase();
}
