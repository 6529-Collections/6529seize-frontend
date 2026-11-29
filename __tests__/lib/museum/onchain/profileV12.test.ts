/**
 * @jest-environment node
 */
// Profile V1.2 and a second release: the Museum's release 2 gives every subject a new version
// under PRV_PROFILE_V1.2, with optional vocabulary terms and exact EDTF dates. The reader shows
// each subject's current version, counts subjects rather than versions, and still verifies.
import fs from "node:fs";
import path from "node:path";
import { keccak256, sha256, toBytes, type Hex } from "viem";
import { onchainMuseumView } from "@/app/museum/network-onchain/_components/view";
import {
  fixtureStore,
  payloadBytes,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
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
import { recordsInRelease } from "@/lib/museum/onchain/releases";

const EXAMPLES = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "fixtures",
  "museum-onchain-profile",
  "v1-2-examples"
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

describe("profile V1.2 example records", () => {
  it("reads a V1.2 work with vocabulary terms against its V1.2 schema only", () => {
    const work = example("entity.century-31.v1-2.json");
    const core = readProfileCore(work.payload);
    expect(core?.profileVersion).toBe("PRV_PROFILE_V1.2");
    expect(core?.body["classified_as"]).toEqual([
      "http://vocab.getty.edu/aat/300133025",
      "http://vocab.getty.edu/aat/300266042",
    ]);
    expect(checkProfileVersion(core, factsOf(work))).toBeNull();
    // A V1.2 payload held under a V1.1 schema is not the record its version says it is.
    expect(checkProfileVersion(core, factsOf(work, "PRV_ENTITY_V1.1"))).toBe(
      "schema"
    );
  });

  it("reads an event dated by an EDTF season", () => {
    const sale = example("event.example-sale-season.v1-2.json");
    const core = readProfileCore(sale.payload);
    expect(core?.body["when"]).toBe("1938-23");
    expect(checkProfileVersion(core, factsOf(sale))).toBeNull();
  });

  it("reads a declaration that names profile V1.2", () => {
    const declaration = example(
      "registry-declaration.sepolia-museum.v1-2.json"
    );
    const core = readProfileCore(declaration.payload);
    expect(core?.body["profile_version"]).toBe("PRV_PROFILE_V1.2");
    expect(checkProfileVersion(core, factsOf(declaration))).toBeNull();
  });

  it("refuses a profile version it does not know", () => {
    const work = example("entity.century-31.v1-2.json");
    expect(
      readProfileCore({ ...work.payload, profile: "PRV_PROFILE_V1.3" })
    ).toBeNull();
  });
});

const RELEASE_2_AT = "2026-11-29T12:00:00Z";
const SEASON = "2021-21";

/** A release-1 payload as release 2 publishes it: profile V1.2, a revision and V1.2 terms. */
function asV12(localId: string): Record<string, unknown> {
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
    revision: { reason: "correction" },
    body,
  };
}

/** The fixture registry after release 2: every subject has version 2 under profile V1.2. */
function withRelease2(): {
  snapshot: RegistrySnapshot;
  store: Map<string, Uint8Array>;
} {
  const base = fixtureRegistrySnapshot(profileFixture);
  const store = fixtureStore();
  const schemas = { ...base.schemas };
  const effectiveAt = Date.parse(RELEASE_2_AT) / 1000;
  const subjects = base.subjects.map((subject, index) => {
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
    firstSequence: base.subjects.length + 1,
    recordCount: base.subjects.length,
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

describe("a second release under profile V1.2", () => {
  it("shows each subject's current version and still verifies every record", async () => {
    const { snapshot, store } = withRelease2();
    const museum = await buildOnchainMuseum(
      snapshot,
      storeFetcher(store),
      0,
      "fixture"
    );
    // Subjects, not versions: fifteen records, each at version 2.
    expect(museum.records).toHaveLength(profileFixture.records.length);
    expect(museum.counts.verified).toBe(profileFixture.records.length);
    expect(museum.records.map((r) => r.version.version)).toEqual(
      profileFixture.records.map(() => 2)
    );
    expect(
      new Set(museum.records.map((r) => r.profile?.profileVersion))
    ).toEqual(new Set(["PRV_PROFILE_V1.2"]));
    expect(museum.declaration).toMatchObject({
      state: "verified",
      profileVersion: "PRV_PROFILE_V1.2",
    });
    // The text the document record names still verifies.
    const document = museum.records.find(
      (r) => r.profile?.localId === "6529NM-DOC-0001"
    );
    expect(document?.text?.state).toBe("verified");
    // The page states the registry's two releases; fifteen of 589 subjects do not match.
    expect(museum.expected).toEqual({
      records: 589,
      releases: 2,
      matches: false,
    });
  });

  it("counts each release's subjects: release 1 by first versions, release 2 by current", async () => {
    const { snapshot, store } = withRelease2();
    const museum = await buildOnchainMuseum(
      snapshot,
      storeFetcher(store),
      0,
      "fixture"
    );
    const [release1, release2] = snapshot.releases;
    expect(recordsInRelease(museum.records, release1!)).toHaveLength(15);
    expect(recordsInRelease(museum.records, release2!)).toHaveLength(15);
  });

  it("builds the page view with the vocabulary terms and an EDTF season date", async () => {
    const { snapshot, store } = withRelease2();
    const museum = await buildOnchainMuseum(
      snapshot,
      storeFetcher(store),
      0,
      "fixture"
    );
    const view = onchainMuseumView(museum);
    const work = museum.records.find((r) => r.profile?.kind === "work");
    expect(work?.profile?.body["date"]).toBe(SEASON);
    // Labels, kinds and index groups read the V1.2 records as they read V1.1 ones.
    expect(view.kindOf(work!)).toBe("Work");
    expect(view.groupKeyOf(work!)).not.toBeNull();
    expect(view.labelOf(work!)).not.toBe("");
    for (const record of museum.records)
      expect(() => view.edgesOf(record)).not.toThrow();
  });
});
