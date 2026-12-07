/**
 * @jest-environment node
 */
// Profile V1.3: the nine PRV_*_V1.3 schemas registered on the Museum's Sepolia registry. V1.3 keeps
// the core fields and the subject derivation, and every field it adds is optional, so the reader
// checks a V1.3 payload against its V1.3 schema as it checks a V1.2 one.
import fs from "node:fs";
import path from "node:path";
import { keccak256, sha256, toBytes, type Hex } from "viem";
import {
  fixtureStore,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
import {
  asV12,
  RELEASE_2_AT,
} from "@/__tests__/fixtures/museum-onchain-profile/release2";
import { rawCidFromSha256 } from "@/lib/museum/onchain/cid";
import { HASH_ALGORITHM_KECCAK256 } from "@/lib/museum/onchain/constants";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import { canonicalizeJsonBytes } from "@/lib/museum/onchain/jcs";
import { buildOnchainMuseum } from "@/lib/museum/onchain/museum";
import {
  checkProfileVersion,
  readProfileCore,
} from "@/lib/museum/onchain/profile";
import type {
  RegistryRelease,
  RegistrySnapshot,
} from "@/lib/museum/onchain/registry";

const V13 = "PRV_PROFILE_V1.3";

const EXAMPLES = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "fixtures",
  "museum-onchain-profile",
  "v1-3-examples"
);

type Example = {
  envelope: {
    recordType: string;
    schema: string;
    subjectId: Hex;
    version: number;
    effectiveAt: number;
  };
  payload: Record<string, unknown>;
};

function example(name: string): Example {
  return JSON.parse(
    fs.readFileSync(path.join(EXAMPLES, name), "utf8")
  ) as Example;
}

function factsOf(e: Example, schemaLiteral = e.envelope.schema) {
  return {
    subjectId: e.envelope.subjectId,
    recordType: e.envelope.recordType,
    schemaLiteral,
    effectiveAt: e.envelope.effectiveAt,
    version: e.envelope.version,
  };
}

/**
 * Each V1.3 schema's ID, as toolkit v0.7.0's `profile/profile.json` lists it. On 6 December 2026,
 * at block 12,282,485, the Museum's Sepolia registry returned each literal and document digest for
 * these IDs from `schema(id)`.
 */
const V13_SCHEMA_IDS: Readonly<Record<string, Hex>> = {
  PRV_REGISTRY_V1_3:
    "0x9f29fa567d744ed8e84332447566ef08c0b429d43f7ec04d180d85ecb35d3e15",
  PRV_ENTITY_V1_3:
    "0x6eebd4724af9fedfa08f8623a3dbc0733f6977c4575aa460e8ce8eceedaf91a5",
  PRV_RELATION_V1_3:
    "0xcdcd4dbc40b1dff021be0d2033351244b106252e3891752636cea2eb3b3ebc79",
  PRV_EVENT_V1_3:
    "0xb299e7724151e108f69bc3dbe5425d97492ba3b471adba737bf0107b7c89e625",
  PRV_DECISION_V1_3:
    "0x8f539b4f5e5bf76e122d2ef5bdb49767cb113e5a6edcd70f07dc0820da7590a0",
  PRV_OBSERVATION_V1_3:
    "0x3917836e8fb671bccf3754b7c8a67997b8abdbf708abc377d14bd539c56f025e",
  PRV_RIGHTS_V1_3:
    "0x25ecc7a1aee26dc6274705ce33b077606026954f80825d66f5c28b0ddfee614a",
  PRV_DOCUMENT_V1_3:
    "0xb52bb03e8d2a5505a7621f3bd989d73be74c659b80c7e39d302107cfcdcf390a",
  PRV_ATTESTATION_V1_3:
    "0x7b82608d4a8f3c620bf71a84e1bd040bc64c153393a5575e809de5a4300e4fcd",
};

describe("profile V1.3 schemas", () => {
  it.each(Object.entries(V13_SCHEMA_IDS))(
    "derives the registered ID of %s from the literal the reader expects",
    (key, id) => {
      const recordType = key.replace(/_V1_3$/u, "");
      expect(keccak256(toBytes(`${recordType}_V1.3`))).toBe(id);
    }
  );
});

describe("profile V1.3 example records", () => {
  it.each([
    "entity.century-31.v1-3.json",
    "registry-declaration.sepolia-museum.v1-3.json",
    "decision.example-accession-1938.v1-3.json",
    "observation.example-condition-1955.v1-3.json",
    "rights.example-moral-rights.v1-3.json",
  ])("reads %s against its V1.3 schema only", (name) => {
    const record = example(name);
    const core = readProfileCore(record.payload);
    expect(core?.profileVersion).toBe(V13);
    expect(record.envelope.schema).toBe(`${record.envelope.recordType}_V1.3`);
    expect(checkProfileVersion(core, factsOf(record))).toBeNull();
    // A V1.3 payload held under a V1.2 schema is not the record its version says it is.
    expect(
      checkProfileVersion(
        core,
        factsOf(record, `${record.envelope.recordType}_V1.2`)
      )
    ).toBe("schema");
  });

  it("reads a decision dated in body.when, carried over from 1938", () => {
    const decision = example("decision.example-accession-1938.v1-3.json");
    const core = readProfileCore(decision.payload);
    expect(core?.body["when"]).toBe("1938-11-05");
    expect(core?.revisionReason).toBe("migration");
  });

  it("reads an observation that ended in 1955, effective when the institution stated it", () => {
    const observation = example("observation.example-condition-1955.v1-3.json");
    const core = readProfileCore(observation.payload);
    expect(core?.body["observed_to"]).toBe("1955-03-03T17:00:00Z");
    expect(core?.effectiveAt).toBe("2026-12-05T00:00:00Z");
    expect(checkProfileVersion(core, factsOf(observation))).toBeNull();
  });

  it("reads the moral_rights kind V1.3 adds", () => {
    const rights = example("rights.example-moral-rights.v1-3.json");
    expect(readProfileCore(rights.payload)?.kind).toBe("moral_rights");
  });
});

/** A release-1 payload published again under profile V1.3. */
function asV13(localId: string): Record<string, unknown> {
  const payload = asV12(localId);
  const body = { ...(payload["body"] as Record<string, unknown>) };
  if (payload["record_type"] === "PRV_REGISTRY") body["profile_version"] = V13;
  return { ...payload, profile: V13, body };
}

/** The fixture registry after a sealed release 2 that gives every subject a V1.3 version. */
function withV13Release(): {
  snapshot: RegistrySnapshot;
  store: Map<string, Uint8Array>;
} {
  const base = fixtureRegistrySnapshot(profileFixture);
  const store = fixtureStore();
  const schemas = { ...base.schemas };
  const effectiveAt = Date.parse(RELEASE_2_AT) / 1000;
  const subjects = base.subjects.map((subject, index) => {
    const record = profileFixture.records[index]!;
    const bytes = canonicalizeJsonBytes(asV13(record.local_id));
    const cid = rawCidFromSha256(sha256(bytes));
    store.set(cid.toLowerCase(), bytes);
    const literal = `${record.record_type}_V1.3`;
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
    firstSequence: base.subjects.length + 1,
    recordCount: subjects.length,
  };
  return {
    snapshot: { ...base, schemas, subjects, releases: [release1, release2] },
    store,
  };
}

describe("a release under profile V1.3", () => {
  it("verifies and counts every V1.3 record, the declaration and the text", async () => {
    const { snapshot, store } = withV13Release();
    const museum = await buildOnchainMuseum(
      snapshot,
      storeFetcher(store),
      0,
      "fixture"
    );
    expect(museum.counts.verified).toBe(profileFixture.records.length);
    expect(
      new Set(museum.records.map((record) => record.profile?.profileVersion))
    ).toEqual(new Set([V13]));
    expect(museum.declaration).toMatchObject({
      state: "verified",
      profileVersion: V13,
    });
    const document = museum.records.find(
      (record) => record.profile?.localId === "6529NM-DOC-0001"
    );
    expect(document?.text?.state).toBe("verified");
    expect(museum.expected.matches).toBe(true);
  });
});
