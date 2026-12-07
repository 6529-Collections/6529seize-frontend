/**
 * @jest-environment node
 */
// Profile V1.2 and a second release: the Museum's release 2 gives every subject a new version
// under PRV_PROFILE_V1.2, with optional vocabulary terms and exact EDTF dates. The reader shows
// each subject's current version, counts subjects rather than versions, and still verifies.
import fs from "node:fs";
import path from "node:path";
import { keccak256, sha256, toBytes, type Hex } from "viem";
import { onchainMuseumView } from "@/lib/museum/catalogue/onchainView";
import {
  fixtureStore,
  payloadBytes,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
import {
  asV12,
  SEASON,
  withRelease2,
} from "@/__tests__/fixtures/museum-onchain-profile/release2";
import { rawCidFromSha256 } from "@/lib/museum/onchain/cid";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import { canonicalizeJsonBytes } from "@/lib/museum/onchain/jcs";
import { buildOnchainMuseum, releaseCheck } from "@/lib/museum/onchain/museum";
import {
  checkProfileVersion,
  readProfileCore,
} from "@/lib/museum/onchain/profile";
import type { RegistrySnapshot } from "@/lib/museum/onchain/registry";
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

  it("reads version 1 of a subject carried into a successor registry", () => {
    const work = example("entity.century-31.v1-2.json");
    const revised = (revision: Record<string, unknown>) =>
      readProfileCore({ ...work.payload, revision });
    // The beta.3 registry starts every subject the beta.1 registry held at version 1, with reason
    // `migration`.
    expect(
      checkProfileVersion(
        revised({
          reason: "migration",
          summary: "Moved unchanged from the predecessor registry.",
        }),
        factsOf(work)
      )
    ).toBeNull();
    // Version 1 is `initial` or `migration`; no later version is `initial`.
    expect(
      checkProfileVersion(revised({ reason: "update" }), factsOf(work))
    ).toBe("revision");
    expect(
      checkProfileVersion(revised({ reason: "initial" }), {
        ...factsOf(work),
        version: 2,
      })
    ).toBe("revision");
    expect(
      checkProfileVersion(revised({ reason: "migration" }), {
        ...factsOf(work),
        version: 2,
      })
    ).toBeNull();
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
      readProfileCore({ ...work.payload, profile: "PRV_PROFILE_V1.4" })
    ).toBeNull();
  });
});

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
    // Two sealed releases that count all thirty versions: the registry is whole.
    expect(museum.expected).toEqual({
      records: 15,
      releases: 2,
      versions: 30,
      releasedVersions: 30,
      matches: true,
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

/** The museum built from a snapshot with the fixture payloads and any extra bytes. */
function museumOf(snapshot: RegistrySnapshot, store = fixtureStore()) {
  return buildOnchainMuseum(snapshot, storeFetcher(store), 0, "fixture");
}

describe("release 2 while it is being published and afterwards", () => {
  it("verifies a mix of version-1 V1.1 and version-2 V1.2 records in an open release 2", async () => {
    const { snapshot, store } = withRelease2({ updated: 5, sealed: false });
    const museum = await museumOf(snapshot, store);
    expect(museum.counts.verified).toBe(profileFixture.records.length);
    expect(museum.records.map((r) => r.version.version)).toEqual(
      profileFixture.records.map((_, index) => (index < 5 ? 2 : 1))
    );
    expect(
      new Set(museum.records.map((r) => r.profile?.profileVersion))
    ).toEqual(new Set(["PRV_PROFILE_V1.1", "PRV_PROFILE_V1.2"]));
    expect(museum.declaration.state).toBe("verified");
    const [release1, release2] = snapshot.releases;
    expect(recordsInRelease(museum.records, release1!)).toHaveLength(15);
    expect(recordsInRelease(museum.records, release2!)).toHaveLength(5);
    // Midway through a release the registry is not whole.
    expect(museum.expected).toMatchObject({
      releases: 2,
      versions: 20,
      releasedVersions: 20,
      matches: false,
    });
  });

  it("counts a subject first published in release 2 in release 2 only", async () => {
    const { snapshot, store } = withRelease2();
    const [release1, release2] = snapshot.releases;
    const last = snapshot.subjects.at(-1)!;
    const moved: RegistrySnapshot = {
      ...snapshot,
      subjects: snapshot.subjects.map((subject) =>
        subject === last
          ? {
              ...subject,
              versionCount: 1,
              liveVersionCount: 1,
              firstSequence: subject.version.sequence,
              version: { ...subject.version, version: 1 },
            }
          : subject
      ),
    };
    const museum = await museumOf(moved, store);
    const record = museum.records.find((r) => r.subjectId === last.subjectId)!;
    expect(recordsInRelease([record], release1!)).toHaveLength(0);
    expect(recordsInRelease([record], release2!)).toHaveLength(1);
  });

  it("refuses a declaration whose stated profile version differs from its payload", async () => {
    const { snapshot, store } = withRelease2();
    const declarationSubject = snapshot.subjects.find(
      (s) =>
        profileFixture.records[snapshot.subjects.indexOf(s)]?.local_id ===
        "declaration"
    )!;
    const payload = asV12("declaration");
    const body = { ...(payload["body"] as Record<string, unknown>) };
    body["profile_version"] = "PRV_PROFILE_V1.1";
    const bytes = canonicalizeJsonBytes({ ...payload, body });
    const cid = rawCidFromSha256(sha256(bytes));
    store.set(cid.toLowerCase(), bytes);
    const forged: RegistrySnapshot = {
      ...snapshot,
      subjects: snapshot.subjects.map((subject) =>
        subject === declarationSubject
          ? {
              ...subject,
              version: {
                ...subject.version,
                contentHash: {
                  ...subject.version.contentHash,
                  digest: keccak256(bytes),
                },
                cid,
              },
            }
          : subject
      ),
    };
    const museum = await museumOf(forged, store);
    expect(museum.declaration.state).toBe("mismatch");
  });

  it("refuses a V1.1 payload under a V1.2 schema", () => {
    const payload = JSON.parse(
      new TextDecoder().decode(payloadBytes("6529NM-W-0001"))
    ) as Record<string, unknown>;
    const record = profileFixture.records.find(
      (r) => r.local_id === "6529NM-W-0001"
    )!;
    const core = readProfileCore(payload);
    expect(core?.profileVersion).toBe("PRV_PROFILE_V1.1");
    expect(
      checkProfileVersion(core, {
        subjectId: record.subjectId,
        recordType: record.record_type,
        schemaLiteral: "PRV_ENTITY_V1.2",
        effectiveAt: record.effectiveAt,
        version: 1,
      })
    ).toBe("schema");
  });
});

describe("the release check", () => {
  /**
   * A registry shaped like the Museum's beta.3 registry: release 1 publishes
   * 3,467 subjects at version 1; each later release gives `updates` of them
   * a new version and adds `added` new subjects. Payloads no gateway serves.
   */
  function registryOf(
    later: readonly { readonly updates: number; readonly added: number }[],
    { sealed = true }: { sealed?: boolean } = {}
  ): RegistrySnapshot {
    const base = fixtureRegistrySnapshot(profileFixture);
    const template = base.subjects[0]!;
    const subject = (
      index: number,
      versionCount: number,
      sequence: number
    ) => ({
      ...template,
      subjectId: keccak256(toBytes(`subject ${index}`)),
      versionCount,
      liveVersionCount: versionCount,
      firstSequence: index + 1,
      version: {
        ...template.version,
        version: versionCount,
        sequence,
        cid: rawCidFromSha256(sha256(toBytes(`absent ${index}`))),
      },
    });
    const subjects = Array.from({ length: 3467 }, (_, index) =>
      subject(index, 1, index + 1)
    );
    const releases = [
      {
        ...base.releases[0]!,
        releaseId: 1,
        firstSequence: 1,
        recordCount: 3467,
      },
    ];
    let sequence = 3467;
    later.forEach(({ updates, added }, offset) => {
      const firstSequence = sequence + 1;
      for (let index = 0; index < updates; index += 1) {
        const current = subjects[index]!;
        sequence += 1;
        subjects[index] = subject(index, current.versionCount + 1, sequence);
      }
      for (let index = 0; index < added; index += 1) {
        sequence += 1;
        subjects.push(subject(subjects.length, 1, sequence));
      }
      releases.push({
        ...base.releases[0]!,
        releaseId: offset + 2,
        isSealed: sealed || offset < later.length - 1,
        firstSequence,
        recordCount: updates + added,
      });
    });
    return { ...base, subjects, releases };
  }

  it("matches the beta.3 registry after release 2, and after a release 3, with no change", async () => {
    // Release 2: 204 new versions and 2 new subjects, 3,469 subjects in 3,673 versions.
    const release2 = await museumOf(
      registryOf([{ updates: 204, added: 2 }]),
      new Map()
    );
    expect(release2.records).toHaveLength(3469);
    expect(release2.expected).toEqual({
      releases: 2,
      records: 3469,
      versions: 3673,
      releasedVersions: 3673,
      matches: true,
    });
    const release3 = registryOf([
      { updates: 204, added: 2 },
      { updates: 30, added: 5 },
    ]);
    expect(releaseCheck(release3)).toMatchObject({
      releases: 3,
      records: 3474,
      matches: true,
    });
  });

  it("does not match with no release, an open release, or versions outside every release", () => {
    expect(releaseCheck({ releases: [], subjects: [] }).matches).toBe(false);
    expect(
      releaseCheck(registryOf([{ updates: 10, added: 1 }], { sealed: false }))
        .matches
    ).toBe(false);
    const whole = registryOf([{ updates: 10, added: 1 }]);
    const stray = {
      ...whole,
      subjects: [
        ...whole.subjects,
        { ...whole.subjects.at(-1)!, subjectId: keccak256(toBytes("stray")) },
      ],
    };
    expect(releaseCheck(stray)).toMatchObject({
      versions: 3479,
      releasedVersions: 3478,
      matches: false,
    });
  });
});
