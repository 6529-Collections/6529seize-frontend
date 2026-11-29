import { keccak256, sha256, toBytes } from "viem";
import { rawCidFromSha256 } from "@/lib/museum/onchain/cid";
import { HASH_ALGORITHM_KECCAK256 } from "@/lib/museum/onchain/constants";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import { canonicalizeJsonBytes } from "@/lib/museum/onchain/jcs";
import type {
  RegistryRelease,
  RegistrySnapshot,
} from "@/lib/museum/onchain/registry";
import { fixtureStore, payloadBytes, profileFixture } from "./index";

/**
 * The fixture registry after the Museum's release 2, which gives every subject
 * a version 2 under PRV_PROFILE_V1.2 with vocabulary terms and an EDTF season
 * date. `updated` and `sealed` stage release 2 midway through publishing.
 */
export const RELEASE_2_AT = "2026-11-29T12:00:00Z";
export const SEASON = "2021-21";

/** A release-1 payload as release 2 publishes it: profile V1.2, a revision and V1.2 terms. */
export function asV12(localId: string): Record<string, unknown> {
  const payload = JSON.parse(
    new TextDecoder().decode(payloadBytes(localId))
  ) as Record<string, unknown>;
  const body = { ...(payload["body"] as Record<string, unknown>) };
  if (payload["record_type"] === "PRV_REGISTRY") {
    body["profile_version"] = "PRV_PROFILE_V1.2";
  }
  if (payload["record_type"] === "PRV_ENTITY") {
    body["classified_as"] = ["http://vocab.getty.edu/aat/300133025"];
    body["materials"] = ["http://vocab.getty.edu/aat/300028566"];
    body["techniques"] = ["http://vocab.getty.edu/aat/300054641"];
    if (Array.isArray(body["created_by"])) {
      body["created_by"] = body["created_by"].map((role: unknown) =>
        typeof role === "object" && role !== null
          ? {
              ...role,
              role_classified_as: ["http://vocab.getty.edu/aat/300025103"],
            }
          : role
      );
    }
    if (payload["kind"] === "work") body["date"] = SEASON;
  }
  return {
    ...payload,
    profile: "PRV_PROFILE_V1.2",
    effective_at: RELEASE_2_AT,
    revision: {
      reason: "update",
      summary: "Release 2: profile V1.2 and catalogue updates.",
    },
    body,
  };
}

/** The fixture registry after release 2: every subject has version 2 under profile V1.2. */
export function withRelease2({
  updated = profileFixture.records.length,
  sealed = true,
}: { updated?: number; sealed?: boolean } = {}): {
  snapshot: RegistrySnapshot;
  store: Map<string, Uint8Array>;
} {
  const base = fixtureRegistrySnapshot(profileFixture);
  const store = fixtureStore();
  const schemas = { ...base.schemas };
  const effectiveAt = Date.parse(RELEASE_2_AT) / 1000;
  const subjects = base.subjects.map((subject, index) => {
    // While release 2 is being published, later subjects are still at version 1.
    if (index >= updated) return subject;
    const record = profileFixture.records[index]!;
    const bytes = canonicalizeJsonBytes(asV12(record.local_id));
    const cid = rawCidFromSha256(sha256(bytes));
    store.set(cid.toLowerCase(), bytes);
    const literal = `${record.record_type}_V1.2`;
    const schemaId = keccak256(toBytes(literal));
    schemas[schemaId] = {
      ...base.schemas[subject.version.schemaId]!,
      schemaId,
      literal,
    };
    return {
      ...subject,
      versionCount: 2,
      liveVersionCount: 2,
      version: {
        ...subject.version,
        version: 2,
        sequence: base.subjects.length + index + 1,
        releaseId: 2,
        schemaId,
        contentHash: {
          ...subject.version.contentHash,
          algorithm: HASH_ALGORITHM_KECCAK256,
          digest: keccak256(bytes),
        },
        effectiveAt,
        cid,
      },
    };
  });
  const release1 = base.releases[0]!;
  const release2: RegistryRelease = {
    ...release1,
    releaseId: 2,
    isSealed: sealed,
    firstSequence: base.subjects.length + 1,
    recordCount: updated,
  };
  return {
    snapshot: {
      ...base,
      schemas,
      subjects,
      releases: [release1, release2],
    },
    store,
  };
}
