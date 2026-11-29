/**
 * @jest-environment node
 */
// The index's collection groups, the texts page's grouping and lines, and the
// counts and profile version the pages state.
import {
  collectionGroupFor,
  collectionGroups,
  profileVersionNumber,
  profileVersionOf,
  recordCounts,
} from "@/lib/museum/onchain/collection";
import type {
  OnchainMuseumRecord,
  OnchainMuseumSnapshot,
} from "@/lib/museum/onchain/museum";
import {
  buildOnchainMuseumView,
  type OnchainLabeler,
  type OnchainMuseumView,
} from "@/lib/museum/onchain/presentation";
import {
  repeatedTitles,
  textLines,
  workingDocumentOf,
} from "@/lib/museum/onchain/texts";
import { liveGeneratorOf } from "@/lib/museum/onchain/works";
import { byLocalId, extendedSnapshot, GENERATOR } from "./extendedFixture";

const labeler: OnchainLabeler = {
  entityGroup: (key) => `group:${key}`,
  entitySingular: (key) => `entity:${key}`,
  family: (recordType) => `family:${recordType}`,
  recordKind: (family, kind) => `${family}/${kind}`,
  recordKindPlural: (family, kind) => `${family}/${kind}s`,
  documentKind: (kind) => `document:${kind}`,
  relation: (kind, source, target) => `${source} [${kind}] ${target}`,
  dated: (kind, isoDate) => `${kind} ${isoDate.slice(0, 10)}`,
  textGroup: (kind) => `texts:${kind}`,
  unverifiedGroup: () => "unverified",
};

let snapshot: OnchainMuseumSnapshot;
let view: OnchainMuseumView;

const find = (localId: string) => byLocalId(snapshot, localId);

beforeAll(async () => {
  snapshot = await extendedSnapshot();
  view = buildOnchainMuseumView(snapshot, {
    labeler,
    compare: (left, right) => left.localeCompare(right, "en-US"),
  });
});

function works(): OnchainMuseumRecord[] {
  return [
    ...(view.entityGroups.find((group) => group.key === "work")?.records ?? []),
  ];
}

describe("collectionGroups", () => {
  it("groups held works by accession, pictured accessions first", () => {
    const groups = collectionGroups(view, works());
    expect(groups.map((group) => group.accessionNumber)).toEqual([
      "6529NM.2026.002",
      "6529NM.2026.001",
    ]);
    const [keys, casey] = groups;
    expect(keys).toMatchObject({ pictured: 1, generative: false, lot: null });
    expect(keys?.entryRecords).toEqual([]);
    expect(casey).toMatchObject({ pictured: 0, generative: true });
    expect(casey?.works.map((work) => work.profile?.localId)).toEqual([
      "6529NM-W-0001",
    ]);
  });

  it("names the artists the works share, and the records of their entry", () => {
    const casey = collectionGroupFor(
      collectionGroups(view, works()),
      "6529NM.2026.001"
    );
    expect(casey?.sharedCreators.map((item) => item.profile?.localId)).toEqual([
      "6529NM-ART-0001",
    ]);
    // The acquisition is read too, though the shared artist names the group.
    expect(casey?.sharedAcquisition?.profile?.localId).toBe(
      "6529NM-CA-2026-001"
    );
    expect(casey?.lot?.profile?.localId).toBe("6529NM.2026.001");
    expect(casey?.entryRecords.map((item) => item.profile?.localId)).toEqual([
      "6529NM.2026.001.DECISION",
    ]);
    expect(casey?.textGroup?.key).toBe("accession:6529NM.2026.001");
    expect(collectionGroupFor([], "6529NM.2026.001")).toBeNull();
  });

  it("finds a generative work's live generator", () => {
    expect(liveGeneratorOf(view, find("6529NM-W-0001"))).toBe(GENERATOR);
    expect(liveGeneratorOf(view, find("6529NM-W-0008"))).toBeNull();
  });
});

describe("text groups", () => {
  it("places a text by the accession its about names, before its folder", () => {
    expect(view.textGroupOf(find("DOC-LINKED"))).toMatchObject({
      kind: "accession",
      contextId: "6529NM.2026.002",
    });
    // Without such a link a proposal text stays with its proposal.
    expect(view.textGroupOf(find("DOC-ESSAY-1"))?.kind).toBe("proposedGift");
  });

  it("gathers working documents in one group, the README included", () => {
    expect(workingDocumentOf(find("6529NM-DOC-0001"), "Policies")).toBe(
      "folderGuide"
    );
    expect(workingDocumentOf(find("DOC-WP"), "WP-3 source register")).toBe(
      "processNote"
    );
    expect(
      workingDocumentOf(
        find("DOC-STATE"),
        "Keys and Gates publication integration — current state"
      )
    ).toBe("processNote");
    expect(
      workingDocumentOf(find("DOC-ESSAY-1"), "Conflict at Its Edges")
    ).toBeNull();
    for (const id of ["6529NM-DOC-0001", "DOC-WP", "DOC-STATE"]) {
      expect(view.textGroupOf(find(id))?.kind).toBe("documentation");
    }
  });

  it("tells repeated titles apart by subject, its kind, then folder", () => {
    const repeated = repeatedTitles(view);
    expect(repeated.has("technical and condition review")).toBe(true);
    expect(repeated.has("acquisition narrative")).toBe(false);
    const proposal = view.textGroupOf(find("DOC-ESSAY-1"));
    const lines = textLines(view, proposal?.records ?? [], repeated);
    const byId = new Map(
      lines.map((line) => [line.record.profile?.localId, line.distinction])
    );
    // The essay about the publication differs from the two about the
    // same-named acquisition by its subject's kind; those two by folder.
    expect(byId.get("DOC-ESSAY-1")).toMatchObject({
      by: "subject",
      withKind: true,
    });
    expect(byId.get("DOC-ESSAY-2")).toEqual({
      by: "folder",
      folder: "Entities",
    });
    expect(byId.get("DOC-ESSAY-3")).toEqual({
      by: "folder",
      folder: "Chronologies",
    });
    const [review] = textLines(view, [find("DOC-REVIEW-1")], repeated);
    expect(review?.distinction).toMatchObject({
      by: "subject",
      withKind: false,
    });
    expect(review?.working).toBeNull();
    const [unique] = textLines(view, [find("DOC-LINKED")], repeated);
    expect(unique?.distinction).toBeNull();
  });
});

describe("counts and the profile version", () => {
  it("counts texts among the registry's records", () => {
    const counts = recordCounts(view);
    expect(counts.total).toBe(snapshot.records.length);
    expect(counts.texts).toBe(view.texts.length);
    expect(counts.total).toBe(counts.texts + counts.others);
  });

  it("reads the version the declaration names, else the records'", () => {
    expect(profileVersionNumber("PRV_PROFILE_V1.1")).toBe("1.1");
    expect(profileVersionNumber("PRV_PROFILE_V1.2")).toBe("1.2");
    expect(profileVersionNumber("PRV_PROFILE")).toBeNull();
    expect(profileVersionNumber(null)).toBeNull();
    expect(profileVersionOf(snapshot)).toBe("1.1");
    expect(
      profileVersionOf({
        ...snapshot,
        declaration: { ...snapshot.declaration, profileVersion: null },
      })
    ).toBe("1.1");
    expect(
      profileVersionOf({
        ...snapshot,
        declaration: {
          ...snapshot.declaration,
          profileVersion: "PRV_PROFILE_V1.2",
        },
      })
    ).toBe("1.2");
  });
});
