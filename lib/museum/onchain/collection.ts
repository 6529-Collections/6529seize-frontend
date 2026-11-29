import { familyOf, identifiersOf } from "./fields";
import type { OnchainMuseumRecord } from "./museum";
import type { OnchainMuseumView } from "./presentation";
import type { OnchainTextGroup } from "./texts";
import {
  collectionOf,
  creatorsOf,
  isGenerative,
  memberships,
  workImage,
} from "./works";

/**
 * What the index says about the works the Museum holds: the works of each
 * accession, the plain name they share and the records that state how they
 * entered the collection. Read from relations, `body.members`,
 * `body.identifiers` and `about`; nothing here is copy.
 */
export interface OnchainCollectionGroup {
  /** A stable key: the accession's subject ID, or "" for works with none. */
  readonly key: string;
  /** The accession the works are part of. */
  readonly accession: OnchainMuseumRecord | null;
  readonly accessionNumber: string | null;
  /** The artists every work names, in the first work's order; else none. */
  readonly sharedCreators: readonly OnchainMuseumRecord[];
  /** The acquisition every work is part of, if any. */
  readonly sharedAcquisition: OnchainMuseumRecord | null;
  readonly works: readonly OnchainMuseumRecord[];
  /** Works with a verified presentation image. */
  readonly pictured: number;
  /** Every work is generative software with no published image. */
  readonly generative: boolean;
  /** The accession's lot: the set of objects it accepted, if published. */
  readonly lot: OnchainMuseumRecord | null;
  /** Decisions and events about the accession or its lot, oldest first. */
  readonly entryRecords: readonly OnchainMuseumRecord[];
  /** The texts page group for the accession, when it has texts. */
  readonly textGroup: OnchainTextGroup | null;
}

const ENTRY_FAMILIES = new Set(["PRV_DECISION", "PRV_EVENT"]);

/**
 * Order for identifiers, not words: ISO timestamps and accession numbers sort
 * by code point, the same in every locale.
 */
function byCodepoint(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function sameIds(
  left: readonly OnchainMuseumRecord[],
  right: readonly OnchainMuseumRecord[]
): boolean {
  return (
    left.length === right.length &&
    left.every((item, index) => item.subjectId === right[index]?.subjectId)
  );
}

function sharedCreatorsOf(
  view: OnchainMuseumView,
  works: readonly OnchainMuseumRecord[]
): OnchainMuseumRecord[] {
  const [first, ...rest] = works.map((work) => creatorsOf(view, work));
  if (first === undefined || first.length === 0) return [];
  return rest.every((creators) => sameIds(first, creators)) ? first : [];
}

function sharedAcquisitionOf(
  view: OnchainMuseumView,
  works: readonly OnchainMuseumRecord[]
): OnchainMuseumRecord | null {
  const [first, ...rest] = works.map((work) =>
    memberships(view, work, "acquisition")
  );
  return (
    first?.find((acquisition) =>
      rest.every((list) =>
        list.some((item) => item.subjectId === acquisition.subjectId)
      )
    ) ?? null
  );
}

/** Sets that carry an accession number: the accession and its lot. */
function setsNumbered(
  view: OnchainMuseumView,
  accessionNumber: string
): OnchainMuseumRecord[] {
  return view.snapshot.records.filter(
    (record) =>
      record.profile?.kind === "set" &&
      identifiersOf(record, "accession_number").includes(accessionNumber)
  );
}

function effectiveAt(record: OnchainMuseumRecord): string {
  return record.profile?.effectiveAt ?? "";
}

function entryRecordsOf(
  view: OnchainMuseumView,
  sets: readonly OnchainMuseumRecord[]
): OnchainMuseumRecord[] {
  const found = new Map<string, OnchainMuseumRecord>();
  for (const set of sets) {
    for (const record of view.recordsAbout(set)) {
      if (ENTRY_FAMILIES.has(familyOf(record))) {
        found.set(record.subjectId, record);
      }
    }
  }
  return [...found.values()].sort((left, right) =>
    byCodepoint(effectiveAt(left), effectiveAt(right))
  );
}

function buildGroup(
  view: OnchainMuseumView,
  accession: OnchainMuseumRecord | null,
  works: readonly OnchainMuseumRecord[]
): OnchainCollectionGroup {
  const accessionNumber =
    accession === null
      ? null
      : (identifiersOf(accession, "accession_number")[0] ?? null);
  let sets: OnchainMuseumRecord[] = accession === null ? [] : [accession];
  if (accessionNumber !== null) sets = setsNumbered(view, accessionNumber);
  const sharedCreators = sharedCreatorsOf(view, works);
  const images = works.filter((work) => workImage(view, work) !== null);
  return {
    key: accession?.subjectId ?? "",
    accession,
    accessionNumber,
    sharedCreators,
    sharedAcquisition: sharedAcquisitionOf(view, works),
    works,
    pictured: images.length,
    generative:
      works.length > 0 && images.length === 0 && works.every(isGenerative),
    lot: sets.find((set) => view.groupKeyOf(set) === "lot") ?? null,
    entryRecords: entryRecordsOf(view, sets),
    textGroup:
      accessionNumber === null
        ? null
        : (view.textGroups.find(
            (group) =>
              group.kind === "accession" && group.contextId === accessionNumber
          ) ?? null),
  };
}

/**
 * The works in the collection by the accession they are part of. Accessions
 * whose works have images come first, so the collection leads with its art;
 * then by accession number, and works with no accession last.
 */
export function collectionGroups(
  view: OnchainMuseumView,
  works: readonly OnchainMuseumRecord[]
): OnchainCollectionGroup[] {
  const byAccession = new Map<string, OnchainMuseumRecord[]>();
  const accessions = new Map<string, OnchainMuseumRecord | null>();
  for (const work of works) {
    if (collectionOf(view, work) === null) continue;
    const accession = memberships(view, work, "accession")[0] ?? null;
    const key = accession?.subjectId ?? "";
    byAccession.set(key, [...(byAccession.get(key) ?? []), work]);
    accessions.set(key, accession);
  }
  return [...byAccession.entries()]
    .map(([key, members]) =>
      buildGroup(view, accessions.get(key) ?? null, members)
    )
    .sort(
      (left, right) =>
        Number(right.pictured > 0) - Number(left.pictured > 0) ||
        Number(left.accessionNumber === null) -
          Number(right.accessionNumber === null) ||
        byCodepoint(left.accessionNumber ?? "", right.accessionNumber ?? "")
    );
}

/** The collection group for an accession number, for the texts page. */
export function collectionGroupFor(
  groups: readonly OnchainCollectionGroup[],
  accessionNumber: string | null
): OnchainCollectionGroup | null {
  if (accessionNumber === null) return null;
  return (
    groups.find((group) => group.accessionNumber === accessionNumber) ?? null
  );
}

/** The records the registry holds and how many of them are texts. */
export function recordCounts(view: OnchainMuseumView): {
  readonly total: number;
  readonly texts: number;
  readonly others: number;
} {
  const total = view.snapshot.records.length;
  const texts = view.texts.length;
  return { total, texts, others: total - texts };
}

/** A profile literal's number: "1.2" for `PRV_PROFILE_V1.2`. */
export function profileVersionNumber(literal: string | null): string | null {
  const parts = (literal ?? "").split("_V");
  const number = parts.length > 1 ? (parts.at(-1) ?? "") : "";
  const digits = number.split(".");
  return digits.length <= 2 && digits.every((part) => /^\d+$/u.test(part))
    ? number
    : null;
}
