/**
 * @jest-environment node
 */
// What the pages state from a record's own fields: its mint and collection
// membership, a year from the work's catalogue entry, a credit line's spelling
// of an artist, and an artist's works in and outside the collection.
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
  artistHoldings,
  catalogueEntryYear,
  membershipStatusOf,
  mintFactOf,
  respelledCreator,
} from "@/lib/museum/onchain/statements";
import { creatorsOf } from "@/lib/museum/onchain/works";
import { byLocalId, extendedSnapshot } from "./extendedFixture";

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

/** The view with some records relabelled, and a text list and links to match. */
function withTexts(
  texts: readonly OnchainMuseumRecord[],
  labels: ReadonlyMap<string, string>,
  about: ReadonlyMap<string, readonly OnchainMuseumRecord[]> = new Map()
): OnchainMuseumView {
  return {
    ...view,
    texts: [...texts],
    labelOf: (record) => labels.get(record.subjectId) ?? view.labelOf(record),
    aboutOf: (record) => about.get(record.subjectId) ?? view.aboutOf(record),
  };
}

/** A copy of a text record as a catalogue entry. */
function asCatalogueEntry(record: OnchainMuseumRecord): OnchainMuseumRecord {
  if (record.profile === null) throw new Error("no profile");
  return {
    ...record,
    profile: { ...record.profile, kind: "catalogue_entry" },
  };
}

describe("mint and collection membership", () => {
  it("reads the statuses the work's own record states", () => {
    const selected = find("6529NM-W-0008");
    expect(mintFactOf(selected)).toEqual({
      status: "pending",
      asOf: "2026-08-01T15:03:35Z",
    });
    expect(membershipStatusOf(selected)).toBe("not_in_collection");
    expect(membershipStatusOf(find("6529NM-W-0001"))).toBe(
      "permanent_collection"
    );
  });

  it("states nothing for a record without those fields", () => {
    const relation = find("6529NM-REL-0001");
    expect(mintFactOf(relation)).toBeNull();
    expect(membershipStatusOf(relation)).toBeNull();
  });
});

describe("catalogueEntryYear", () => {
  it("takes the year from a catalogue entry about the work", () => {
    const work = find("6529NM-W-0001");
    const entry = asCatalogueEntry(find("DOC-LINKED"));
    const labels = new Map([
      [work.subjectId, "CENTURY #31"],
      [entry.subjectId, "Casey Reas, CENTURY #31, 2021"],
    ]);
    const about = new Map([[entry.subjectId, [work]]]);
    expect(catalogueEntryYear(withTexts([entry], labels, about), work)).toBe(
      "2021"
    );
  });

  it("never takes another work's year from a title that only contains it", () => {
    const work = find("6529NM-W-0001");
    const entry = asCatalogueEntry(find("DOC-LINKED"));
    // "Edges" is inside "Conflict at Its Edges", and the entry is not about it.
    const labels = new Map([
      [work.subjectId, "Edges"],
      [entry.subjectId, "Larry Towell, Conflict at Its Edges, 2021"],
    ]);
    expect(catalogueEntryYear(withTexts([entry], labels), work)).toBeNull();
  });

  it("accepts an entry titled exactly with the work's artists, title and year", () => {
    const work = find("6529NM-W-0001");
    const entry = asCatalogueEntry(find("DOC-LINKED"));
    const artists = creatorsOf(view, work).map((item) => view.labelOf(item));
    expect(artists.length).toBeGreaterThan(0);
    const labels = new Map([
      [work.subjectId, "CENTURY #31"],
      [entry.subjectId, `${artists.join(", ")}, CENTURY #31, 2021`],
    ]);
    expect(catalogueEntryYear(withTexts([entry], labels), work)).toBe("2021");
  });

  it("ignores texts that are not catalogue entries", () => {
    const work = find("6529NM-W-0001");
    const essay = find("DOC-LINKED");
    const labels = new Map([
      [work.subjectId, "CENTURY #31"],
      [essay.subjectId, "Casey Reas, CENTURY #31, 2021"],
    ]);
    const about = new Map([[essay.subjectId, [work]]]);
    expect(
      catalogueEntryYear(withTexts([essay], labels, about), work)
    ).toBeNull();
  });
});

describe("respelledCreator", () => {
  it("names the artist a credit line spells otherwise, as whole words", () => {
    const work = find("6529NM-W-0001");
    const name = view.labelOf(creatorsOf(view, work)[0]!);
    const shouted = name.toLocaleUpperCase("en-US");
    expect(
      respelledCreator(view, work, `Gift of punk6529; ${shouted}; W`)
    ).toBe(name);
    expect(respelledCreator(view, work, `Gift of punk6529; ${name}; W`)).toBe(
      null
    );
    // Part of a longer word is not the name.
    expect(respelledCreator(view, work, `Gift of ${shouted}SON; W`)).toBeNull();
  });
});

describe("artistHoldings", () => {
  it("counts an artist's works and the accessions they came through", () => {
    const work = find("6529NM-W-0001");
    const artist = creatorsOf(view, work)[0]!;
    expect(view.groupKeyOf(artist)).toBe("artist");
    const holdings = artistHoldings(view, artist);
    expect(holdings?.held).toBeGreaterThan(0);
    expect(holdings?.accessions.length).toBeGreaterThan(0);
    expect(holdings?.allThroughAccession).toBe(true);
  });

  it("is null for a record that is not an artist", () => {
    expect(artistHoldings(view, find("6529NM-W-0001"))).toBeNull();
  });
});
