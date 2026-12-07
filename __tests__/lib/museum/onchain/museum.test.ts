/**
 * @jest-environment node
 */
import { keccak256, sha256, toBytes, type Hex } from "viem";
import {
  fixtureRecord,
  fixtureStore,
  payloadBytes,
  policiesTextCid,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import {
  buildOnchainMuseum,
  type OnchainMuseumSnapshot,
} from "@/lib/museum/onchain/museum";
import { profileSubjectId } from "@/lib/museum/onchain/profile";
import type {
  RegistrySnapshot,
  RegistrySubject,
} from "@/lib/museum/onchain/registry";

const encoder = new TextEncoder();

function registry(): RegistrySnapshot {
  return fixtureRegistrySnapshot(profileFixture);
}

function build(
  snapshot: RegistrySnapshot = registry(),
  store: Map<string, Uint8Array> = fixtureStore()
) {
  return buildOnchainMuseum(snapshot, storeFetcher(store), 0, "fixture");
}

function subjectOf(
  snapshot: RegistrySnapshot,
  localId: string
): RegistrySubject {
  const { subjectId } = fixtureRecord(localId);
  const subject = snapshot.subjects.find(
    (item) => item.subjectId.toLowerCase() === subjectId.toLowerCase()
  );
  if (subject === undefined) throw new Error(localId);
  return subject;
}

function replaceSubject(
  snapshot: RegistrySnapshot,
  localId: string,
  change: (subject: RegistrySubject) => RegistrySubject
): RegistrySnapshot {
  const target = subjectOf(snapshot, localId);
  return {
    ...snapshot,
    subjects: snapshot.subjects.map((item) =>
      item === target ? change(item) : item
    ),
  };
}

async function recordOf(
  snapshot: RegistrySnapshot,
  localId: string,
  store?: Map<string, Uint8Array>
) {
  const museum = await build(snapshot, store);
  const { subjectId } = fixtureRecord(localId);
  const record = museum.records.find(
    (item) => item.subjectId.toLowerCase() === subjectId.toLowerCase()
  );
  if (record === undefined) throw new Error(localId);
  return { museum, record };
}

describe("buildOnchainMuseum with profile records", () => {
  it("verifies every fixture record, the declaration and the text", async () => {
    const museum = await build();
    expect(museum.counts.verified).toBe(profileFixture.records.length);
    expect(museum.source).toBe("fixture");
    // The fixture is a slice of the beta.1 registry's release 1, so its declaration names that
    // registry, not the one ONCHAIN_MUSEUM_SOURCE reads; the snapshot takes its address from it.
    expect(museum.declaration).toMatchObject({
      state: "verified",
      ns: "6529networkmuseum",
      profileVersion: "PRV_PROFILE_V1.1",
      subjectDerivation: "v1",
      registry: "eip155:11155111:0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03",
      // The profile v1.0 test registry this one succeeds.
      predecessor: "eip155:11155111:0xff4d580292e85a9532e7653fadfd53f97cda6b5e",
    });
    const document = museum.records.find(
      (record) => record.profile?.localId === "6529NM-DOC-0001"
    );
    expect(document?.text).toMatchObject({
      state: "verified",
      byteSize: 681,
      mediaType: "text/markdown",
    });
    expect(document?.text?.text).toMatch(/^# /u);
    expect(document?.label).toBe("Policies and governing sources");
    // Fifteen records at version 1 in one sealed release that counts them all.
    expect(museum.expected).toEqual({
      releases: 1,
      records: 15,
      versions: 15,
      releasedVersions: 15,
      matches: true,
    });
  });

  it("derives each subject ID from the payload's namespace, family and local ID", async () => {
    const museum = await build();
    for (const record of museum.records) {
      const { profile } = record;
      expect(profile).not.toBeNull();
      expect(
        profileSubjectId(profile!.ns, profile!.recordType, profile!.localId)
      ).toBe(record.subjectId.toLowerCase());
    }
    expect(
      keccak256(
        toBytes("6529networkmuseum.subject.prv_entity.v1:6529NM-W-0001")
      )
    ).toBe(fixtureRecord("6529NM-W-0001").subjectId);
  });

  it("withholds a forged payload served for a record's content ID", async () => {
    const store = fixtureStore();
    const { rawCid } = fixtureRecord("6529NM-W-0001");
    const forged = new TextDecoder()
      .decode(payloadBytes("6529NM-W-0001"))
      .replace('"en":"CENTURY #31"', '"en":"CENTURY #32"');
    store.set(rawCid.toLowerCase(), encoder.encode(forged));
    const { museum, record } = await recordOf(
      registry(),
      "6529NM-W-0001",
      store
    );
    expect(record).toMatchObject({
      state: "mismatch",
      check: "digest_mismatch",
      content: null,
      profile: null,
    });
    expect(museum.counts.mismatch).toBe(1);
  });

  it("withholds a verified payload that the registry filed under another subject", async () => {
    const artist = fixtureRecord("6529NM-ART-0001");
    const snapshot = replaceSubject(registry(), "6529NM-W-0001", (subject) => ({
      ...subject,
      version: {
        ...subject.version,
        contentHash: {
          ...subject.version.contentHash,
          digest: artist.contentHash,
        },
        cid: artist.rawCid,
        effectiveAt: artist.effectiveAt,
      },
    }));
    const { record } = await recordOf(snapshot, "6529NM-W-0001");
    expect(record).toMatchObject({
      state: "nonconforming",
      check: "subject_id",
      content: null,
    });
  });

  it("checks the schema and effective time against the registry version", async () => {
    const wrongTime = replaceSubject(
      registry(),
      "6529NM-W-0001",
      (subject) => ({
        ...subject,
        version: {
          ...subject.version,
          effectiveAt: subject.version.effectiveAt + 1,
        },
      })
    );
    expect((await recordOf(wrongTime, "6529NM-W-0001")).record.check).toBe(
      "effective_at"
    );
    const schemaId: Hex = keccak256(toBytes("PRV_ENTITY_V2.0"));
    const base = registry();
    const wrongSchema = replaceSubject(
      {
        ...base,
        schemas: {
          ...base.schemas,
          [schemaId]: {
            ...Object.values(base.schemas)[0]!,
            schemaId,
            literal: "PRV_ENTITY_V2.0",
          },
        },
      },
      "6529NM-W-0001",
      (subject) => ({ ...subject, version: { ...subject.version, schemaId } })
    );
    expect((await recordOf(wrongSchema, "6529NM-W-0001")).record.check).toBe(
      "schema"
    );
  });

  it("rejects a declaration that names another registry", async () => {
    const snapshot = {
      ...registry(),
      registry: "0xee91c45A1893fbb45ce8EeA170eF05d8d85bb850" as const,
    };
    const { museum, record } = await recordOf(snapshot, "declaration");
    expect(museum.declaration.state).toBe("mismatch");
    expect(record).toMatchObject({
      state: "nonconforming",
      check: "declaration",
    });
    // The other records count only under a declaration that verified.
    expect(museum.counts.verified).toBe(0);
  });

  /** Every record, by state and check. */
  function outcomes(museum: OnchainMuseumSnapshot) {
    return museum.records.map(({ state, check }) => ({ state, check }));
  }

  /** The records other than the declaration, all withheld for it. */
  function expectAllWithheld(museum: OnchainMuseumSnapshot) {
    const declarationId = fixtureRecord("declaration").subjectId.toLowerCase();
    const others = museum.records.filter(
      (record) => record.subjectId.toLowerCase() !== declarationId
    );
    expect(others).toHaveLength(profileFixture.records.length - 1);
    for (const record of others) {
      expect(record).toMatchObject({
        state: "nonconforming",
        check: "declaration",
        content: null,
        profile: null,
      });
    }
    expect(museum.counts.verified).toBe(0);
  }

  /**
   * The registry with the declaration's payload changed from `from` to `to`,
   * its digest and raw CID recomputed so that it is still the bytes the
   * registry names, and optionally filed under `subjectId`.
   */
  function withDeclarationPayload(from: string, to: string, subjectId?: Hex) {
    const text = new TextDecoder()
      .decode(payloadBytes("declaration"))
      .replace(from, to);
    expect(text).toContain(to);
    const bytes = encoder.encode(text);
    const cid = `0x01551220${sha256(bytes).slice(2)}` as Hex;
    const store = fixtureStore();
    store.set(cid.toLowerCase(), bytes);
    const snapshot = replaceSubject(registry(), "declaration", (subject) => ({
      ...subject,
      subjectId: subjectId ?? subject.subjectId,
      version: {
        ...subject.version,
        contentHash: {
          ...subject.version.contentHash,
          digest: keccak256(bytes),
        },
        cid,
      },
    }));
    return { snapshot, store };
  }

  it("shows no record when the one declaration has another kind", async () => {
    const { snapshot, store } = withDeclarationPayload(
      '"kind":"declaration"',
      '"kind":"registry"'
    );
    const { museum, record } = await recordOf(snapshot, "declaration", store);
    expect(museum.declaration.state).toBe("mismatch");
    expect(record).toMatchObject({
      state: "nonconforming",
      check: "declaration",
    });
    expectAllWithheld(museum);
  });

  it("shows no record when the one declaration has another local ID", async () => {
    // Filed under the subject ID its new local ID derives to, so the record
    // passes its own subject check and only the declaration check refuses it.
    const subjectId = profileSubjectId(
      "6529networkmuseum",
      "PRV_REGISTRY",
      "registry"
    ) as Hex;
    const { snapshot, store } = withDeclarationPayload(
      '"local_id":"declaration"',
      '"local_id":"registry"',
      subjectId
    );
    const museum = await build(snapshot, store);
    expect(museum.declaration.state).toBe("mismatch");
    const declaration = museum.records.find(
      (item) => item.subjectId.toLowerCase() === subjectId.toLowerCase()
    );
    expect(declaration).toMatchObject({
      state: "nonconforming",
      check: "declaration",
    });
    const others = museum.records.filter((item) => item !== declaration);
    expect(others).toHaveLength(profileFixture.records.length - 1);
    for (const item of others) {
      expect(item).toMatchObject({
        state: "nonconforming",
        check: "declaration",
      });
    }
    expect(museum.counts.verified).toBe(0);
  });

  it("shows no record when the registry holds no declaration", async () => {
    const base = registry();
    const declaration = subjectOf(base, "declaration");
    const museum = await build({
      ...base,
      subjects: base.subjects.filter((subject) => subject !== declaration),
    });
    expect(museum.declaration).toMatchObject({
      state: "missing",
      subjectId: null,
    });
    expect(outcomes(museum)).toEqual(
      museum.records.map(() => ({
        state: "nonconforming",
        check: "declaration",
      }))
    );
    expect(museum.counts.verified).toBe(0);
  });

  it("counts a deleted declaration as missing", async () => {
    const snapshot = replaceSubject(registry(), "declaration", (subject) => ({
      ...subject,
      deleted: true,
      version: { ...subject.version, deleted: true, deletionId: 1 },
    }));
    const { museum, record } = await recordOf(snapshot, "declaration");
    expect(museum.declaration.state).toBe("missing");
    expect(record.state).toBe("deleted");
    expectAllWithheld(museum);
  });

  it("shows no record when the declaration's payload cannot be fetched", async () => {
    const store = fixtureStore();
    store.delete(fixtureRecord("declaration").rawCid.toLowerCase());
    const { museum, record } = await recordOf(registry(), "declaration", store);
    expect(museum.declaration).toMatchObject({
      state: "mismatch",
      subjectId: fixtureRecord("declaration").subjectId,
    });
    expect(record.state).toBe("unavailable");
    expectAllWithheld(museum);
  });

  it("shows no record when the registry holds two declarations", async () => {
    const base = registry();
    const declaration = subjectOf(base, "declaration");
    // A second PRV_REGISTRY subject, here under another namespace's subject ID.
    const second: RegistrySubject = {
      ...declaration,
      subjectId: profileSubjectId("another", "PRV_REGISTRY", "declaration"),
    };
    const museum = await build({
      ...base,
      subjects: [...base.subjects, second],
    });
    expect(museum.declaration).toMatchObject({
      state: "multiple",
      subjectId: null,
      ns: null,
    });
    const first = museum.records.find(
      (record) => record.subjectId === declaration.subjectId
    );
    expect(first).toMatchObject({
      state: "nonconforming",
      check: "declaration",
    });
    expectAllWithheld({
      ...museum,
      records: museum.records.filter(
        (record) => record.subjectId !== second.subjectId
      ),
    });
  });

  it("shows a document's facts but not a text whose bytes do not match", async () => {
    const store = fixtureStore();
    store.set(policiesTextCid.toLowerCase(), encoder.encode("# Forged\n"));
    const { record } = await recordOf(registry(), "6529NM-DOC-0001", store);
    expect(record.state).toBe("mismatch");
    expect(record.check).toBe("text_mismatch");
    expect(record.text?.text).toBeNull();
    expect(record.profile?.kind).toBe("finding_aid");
  });

  it("reports a text no gateway serves as unavailable", async () => {
    const store = fixtureStore();
    store.delete(policiesTextCid.toLowerCase());
    const { record } = await recordOf(registry(), "6529NM-DOC-0001", store);
    expect(record).toMatchObject({
      state: "unavailable",
      check: "text_unavailable",
    });
  });

  it("does not fetch a deleted version", async () => {
    const snapshot = replaceSubject(registry(), "6529NM-W-0001", (subject) => ({
      ...subject,
      deleted: true,
      version: { ...subject.version, deleted: true, deletionId: 1 },
    }));
    const { record } = await recordOf(snapshot, "6529NM-W-0001");
    expect(record.state).toBe("deleted");
    expect(record.content).toBeNull();
  });

  it("does not call a live version with an Arweave ID and no CID deleted", async () => {
    // The registry takes an empty CID when an Arweave ID is given.
    const snapshot = replaceSubject(registry(), "6529NM-W-0001", (subject) => ({
      ...subject,
      version: {
        ...subject.version,
        cid: "0x",
        arweaveId: keccak256(toBytes("arweave transaction")),
      },
    }));
    const { museum, record } = await recordOf(snapshot, "6529NM-W-0001");
    expect(record).toMatchObject({
      state: "unsupported",
      check: "arweave_only",
      content: null,
    });
    expect(museum.counts.deleted).toBe(0);
  });

  /** The payload of 6529NM-W-0001 served under `cid` instead of its raw SHA-256 CID. */
  async function underCid(cid: Hex) {
    const store = fixtureStore();
    store.set(cid.toLowerCase(), payloadBytes("6529NM-W-0001"));
    const snapshot = replaceSubject(registry(), "6529NM-W-0001", (subject) => ({
      ...subject,
      version: { ...subject.version, cid },
    }));
    return (await recordOf(snapshot, "6529NM-W-0001", store)).record;
  }

  it("verifies a payload under a raw Keccak-256 CID, as the toolkit does", async () => {
    const cid =
      `0x01551b20${keccak256(payloadBytes("6529NM-W-0001")).slice(2)}` as Hex;
    const record = await underCid(cid);
    expect(record).toMatchObject({ state: "verified", cidMatches: true });
  });

  it("does not show a payload whose CID it cannot tie to the bytes", async () => {
    // A dag-pb CID over the bytes' SHA-256: the 1 MiB raw-leaf import gives a raw CID for a
    // payload this small, so another importer made it and only an IPFS node can check it.
    const cid =
      `0x01701220${sha256(payloadBytes("6529NM-W-0001")).slice(2)}` as Hex;
    const record = await underCid(cid);
    expect(record).toMatchObject({
      state: "unsupported",
      check: "cid_unchecked",
      cidMatches: null,
      content: null,
    });
  });

  it("reports a CID whose multihash names other bytes as a mismatch", async () => {
    const cid =
      `0x01551b20${keccak256(toBytes("other bytes")).slice(2)}` as Hex;
    const record = await underCid(cid);
    expect(record).toMatchObject({
      state: "mismatch",
      check: "cid_mismatch",
      cidMatches: false,
      content: null,
    });
  });
});
