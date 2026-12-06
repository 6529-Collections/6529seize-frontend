// Copied from 6529-Collections/6529-provenance-app src/profileVersions.ts at commit a26e9965d4b9d143a54e0cfe5bf5b14a6efd5981.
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

/**
 * The key the exports join records by for a token identifier: its scheme, a space and its value, so
 * two schemes never share a key. A `caip19` identifier whose value is `counterparty:RAREPEPE` names
 * no Counterparty asset: the token index reads a `caip19` value only when it is a CAIP-19 ID
 * (profile/docs/token-index.md).
 */
export function tokenMatchKey(scheme: "caip19" | "counterparty", value: string): string {
  return `${scheme} ${value}`;
}

/**
 * The tokens an entity names in `body.identifiers`, as the exports join records by them
 * (`tokenMatchKey`): each `caip19` value as written, and under V1.3 each `counterparty` asset's
 * name. A V1.2 or earlier record gives `counterparty` no meaning, so its value names no token here.
 */
export function entityTokens(payload: unknown): string[] {
  if (payload === null || typeof payload !== "object") return [];
  const body = (payload as { body?: unknown }).body;
  if (body === null || typeof body !== "object") return [];
  const list = (body as { identifiers?: unknown }).identifiers;
  if (!Array.isArray(list)) return [];
  const v13 = isProfileV13(payload);
  const out: string[] = [];
  for (const id of list as unknown[]) {
    if (id === null || typeof id !== "object") continue;
    const { scheme, value } = id as { scheme?: unknown; value?: unknown };
    if (typeof value !== "string") continue;
    if (scheme === "caip19") out.push(tokenMatchKey("caip19", value));
    else if (scheme === "counterparty" && v13) out.push(tokenMatchKey("counterparty", value));
  }
  return out;
}
