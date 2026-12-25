// Copied from 6529-Collections/6529-provenance-app src/profileVersions.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// The profile versions the package knows, and the schema literal a payload's version names. The
// package never imports the profile: test/profileVersions.test.ts checks these against
// profile/profile.json, which lists every schema with its literal and ID.
import { keccak256, toBytes, type Hex } from "viem";

/** Each profile literal a payload's `profile` can name, with its version number. */
export const PROFILE_VERSIONS: Readonly<Record<string, string>> = Object.freeze({
  "PRV_PROFILE_V1.0": "1.0",
  "PRV_PROFILE_V1.1": "1.1",
  "PRV_PROFILE_V1.2": "1.2",
  "PRV_PROFILE_V1.3": "1.3",
});

/** The V1.3 profile literal. The beta.3 Sepolia registry registered its schemas at block 12,277,164. */
export const PROFILE_V1_3 = "PRV_PROFILE_V1.3";

/** The nine record types of profile v1, one per family. */
export const PROFILE_RECORD_TYPES: readonly string[] = Object.freeze([
  "PRV_REGISTRY",
  "PRV_ENTITY",
  "PRV_RELATION",
  "PRV_EVENT",
  "PRV_DECISION",
  "PRV_OBSERVATION",
  "PRV_DOCUMENT",
  "PRV_RIGHTS",
  "PRV_ATTESTATION",
]);

/** The profile versions the IIIF, Linked Art, LIDO and PREMIS exports map. */
export const EXPORT_PROFILES: readonly string[] = Object.freeze([
  "PRV_PROFILE_V1.1",
  "PRV_PROFILE_V1.2",
  "PRV_PROFILE_V1.3",
]);

const own = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);

/**
 * The schema literal a payload's `profile` and `record_type` name, such as `PRV_EVENT_V1.3`: the
 * schema whose ID the registry version should carry (profile/docs/core.md). Undefined for a profile
 * or record type the package does not know.
 */
export function profileSchemaLiteral(profile: unknown, recordType: unknown): string | undefined {
  if (typeof profile !== "string" || typeof recordType !== "string") return undefined;
  if (!own(PROFILE_VERSIONS, profile) || !PROFILE_RECORD_TYPES.includes(recordType)) return undefined;
  return `${recordType}_V${PROFILE_VERSIONS[profile]!}`;
}

/** A literal's ID, as the registry computes it: keccak256 of its ASCII bytes. */
export function profileSchemaId(literal: string): Hex {
  return keccak256(toBytes(literal));
}

/** Whether a payload names profile V1.3. */
export function isProfileV13(payload: unknown): boolean {
  return (
    payload !== null &&
    typeof payload === "object" &&
    (payload as { profile?: unknown }).profile === PROFILE_V1_3
  );
}
