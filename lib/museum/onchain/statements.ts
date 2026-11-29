import { asRecord, museumExt } from "./fields";
import type { OnchainMuseumRecord } from "./museum";
import type { OnchainMuseumView } from "./presentation";
import { textsNaming } from "./texts";
import { collectionOf, creatorsOf, memberships } from "./works";

/** The Museum's own profile fields for a record, under its namespace in `ext`. */
function profileExt(
  record: OnchainMuseumRecord
): Record<string, unknown> | null {
  return asRecord(museumExt(record)?.["profile"]);
}

/** A work's mint as the Museum's record states it: a status and when it held. */
interface OnchainMintFact {
  readonly status: string;
  readonly asOf: string | null;
}

/** The mint the work's own record states (`mint_fact`), or null. */
export function mintFactOf(
  record: OnchainMuseumRecord
): OnchainMintFact | null {
  const fact = asRecord(profileExt(record)?.["mint_fact"]);
  const status = fact?.["status"];
  if (typeof status !== "string" || status === "") return null;
  const asOf = fact?.["as_of"];
  return { status, asOf: typeof asOf === "string" ? asOf : null };
}

/**
 * The collection membership the work's own record states, such as
 * "permanent_collection" or "not_in_collection"; null when it states none.
 */
export function membershipStatusOf(record: OnchainMuseumRecord): string | null {
  const status = asRecord(profileExt(record)?.["collection_membership"])?.[
    "status"
  ];
  return typeof status === "string" && status !== "" ? status : null;
}

/**
 * The year a catalogue entry gives a work in its title, as in "Casey Reas,
 * CENTURY #31, 2021". The entry must be about the work, or its title must be
 * exactly the work's artists, title and year, so a work never takes another
 * work's year.
 */
export function catalogueEntryYear(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string | null {
  const title = view.labelOf(record);
  const artists = creatorsOf(view, record).map((item) => view.labelOf(item));
  for (const text of textsNaming(view, title, "includes")) {
    if (text.profile?.kind !== "catalogue_entry") continue;
    const label = view.labelOf(text).trim();
    const year = /, (\d{4})$/u.exec(label)?.[1];
    if (year === undefined) continue;
    const about = view
      .aboutOf(text)
      .some((item) => item.subjectId === record.subjectId);
    const exact =
      artists.length > 0 &&
      label === `${artists.join(", ")}, ${title}, ${year}`;
    if (about || exact) return year;
  }
  return null;
}

/** A text's words: runs of letters and digits. */
function wordsOf(value: string): string[] {
  return value.match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * The first of the work's artists whose name the credit line has as whole
 * words but spelled otherwise ("Casey REAS" for Casey Reas); null when every
 * name it has matches the artist's record.
 */
export function respelledCreator(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  credit: string
): string | null {
  const creditWords = wordsOf(credit);
  for (const creator of creatorsOf(view, record)) {
    const name = view.labelOf(creator);
    const nameWords = wordsOf(name);
    if (nameWords.length === 0) continue;
    for (let at = 0; at + nameWords.length <= creditWords.length; at += 1) {
      const found = creditWords.slice(at, at + nameWords.length);
      // Names, compared by letters regardless of case.
      const same = found.every(
        (word, index) =>
          word.toLowerCase() === (nameWords[index] ?? "").toLowerCase()
      );
      if (same && found.some((word, index) => word !== nameWords[index])) {
        return name;
      }
    }
  }
  return null;
}

/** An artist's place in the Museum, for the opening of the artist's record. */
interface OnchainArtistHoldings {
  /** Works by the artist in the collection. */
  readonly held: number;
  /** Works by the artist the Museum selected but does not list as held. */
  readonly selected: number;
  /** The accessions the held works came through, by label. */
  readonly accessions: readonly string[];
  /** Whether every held work names the accession it came through. */
  readonly allThroughAccession: boolean;
}

/** The artist's works in and outside the collection; null for a non-artist. */
export function artistHoldings(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): OnchainArtistHoldings | null {
  if (view.groupKeyOf(record) !== "artist") return null;
  const works = view.snapshot.records.filter(
    (item) =>
      view.groupKeyOf(item) === "work" &&
      creatorsOf(view, item).some(
        (creator) => creator.subjectId === record.subjectId
      )
  );
  const held = works.filter((item) => collectionOf(view, item) !== null);
  const perWork = held.map((item) =>
    memberships(view, item, "accession").map((accession) =>
      view.labelOf(accession)
    )
  );
  return {
    held: held.length,
    selected: works.length - held.length,
    accessions: [...new Set(perWork.flat())],
    allThroughAccession:
      perWork.length > 0 && perWork.every((labels) => labels.length > 0),
  };
}
