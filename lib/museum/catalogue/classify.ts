import { bodyOf, bodyText, museumExt } from "@/lib/museum/onchain/fields";
import {
  AAT,
  classesOf,
  entityKind,
  localIdOf,
  museumProfile,
  oldRoute,
  stringOf,
  type Rec,
} from "./recordFields";
import type { AcquisitionPath } from "./types";

/* ----------------------------------------------------------- classifiers */

/**
 * What a set is on the site. `lot` is release 3's accessioned lot (local ID
 * = accession number, members = objects): it joins the acquisition with its
 * accession number and is never an acquisition of its own.
 */
type SetRole =
  | "collection"
  | "acquisition"
  | "series"
  | "exhibition"
  | "lot"
  | null;

const AAT_SERIES = new Set([
  AAT.series, // series (object groupings)
  "http://vocab.getty.edu/aat/300387316", // NOSONAR -- S5332: a vocabulary identifier, never fetched
]);

function isPermanentCollection(record: Rec): boolean {
  if (
    oldRoute(record) === "/museum/network/collection" ||
    localIdOf(record) === "6529NM-C-0001"
  )
    return true;
  return /permanent collection/iu.test(
    stringOf(bodyText(record, "label")) ?? ""
  );
}

/**
 * The role of a set. Release 3 classifies sets with Getty terms (lots for an
 * acquisition, series for a series, whatever the kind); once any set carries
 * the lot term (`classified`), classification decides for every set and
 * release 2's heuristics no longer apply.
 */
export function setRole(record: Rec, classified = false): SetRole {
  const kind = entityKind(record);
  if (kind === "exhibition") return "exhibition";
  if (kind === "collection") return collectionRole(record, classified);
  if (kind !== "set") return null;
  const classes = classesOf(record);
  if (classes.some((value) => AAT_SERIES.has(value))) return "series";
  if (classes.includes(AAT.lots)) return "acquisition";
  if (classified) return "lot";
  const role = stringOf(
    museumProfile(record)["set_role"] ?? bodyOf(record)["set_role"]
  );
  return role === "series" ? "series" : "acquisition";
}

/** A collection: the permanent Collection, or (release 1's seven) a series. */
function collectionRole(record: Rec, classified: boolean): SetRole {
  if (classesOf(record).some((value) => AAT_SERIES.has(value))) return "series";
  const route = oldRoute(record);
  if (route === "/museum/network/collection") return "collection";
  if (classified) return isPermanentCollection(record) ? "collection" : null;
  if (route?.startsWith("/museum/network/projects/") === true) return "series";
  return /permanent collection/iu.test(
    stringOf(bodyText(record, "label")) ?? ""
  )
    ? "collection"
    : "series";
}

/** Whether release 3's classification is on chain: a set carries the lot term. */
export function hasClassifiedLots(records: readonly Rec[]): boolean {
  return records.some(
    (record) =>
      entityKind(record) === "set" && classesOf(record).includes(AAT.lots)
  );
}

/** Normalized `acquisition_path` values a record may state outright. */
const EXPLICIT_PATHS = new Map<string, AcquisitionPath>([
  ["gift", "gift"],
  ["community_purchase", "communityPurchase"],
  ["meme_card_funding", "memeCardFunding"],
  ["meme_card", "memeCardFunding"],
  ["open_call", "openCall"],
]);

function explicitPathOf(record: Rec): AcquisitionPath | null {
  const profile = museumProfile(record);
  const explicit = stringOf(
    bodyOf(record)["acquisition_path"] ??
      profile["acquisition_path"] ??
      profile["path"] ??
      museumExt(record)?.["acquisition_path"]
  );
  if (explicit === null) return null;
  const key = explicit.toLowerCase().replaceAll(/[\s-]+/gu, "_");
  return EXPLICIT_PATHS.get(key) ?? null;
}

/** The method of acquisition a record's Getty term states (gift or purchase). */
function termMethod(record: Rec): string | null {
  const classes = classesOf(record);
  if (classes.includes(AAT.gift)) return "gift";
  return classes.includes(AAT.purchase) ? "purchase" : null;
}

/**
 * The path an acquisition took, from its records: release 3's
 * `ext.6529networkmuseum.acquisition_path`, else the gift or purchase term,
 * else release 2's methods.
 */
export function pathOf(
  records: readonly Rec[],
  programTitles: readonly string[]
): AcquisitionPath | null {
  for (const record of records) {
    const explicit = explicitPathOf(record);
    if (explicit !== null) return explicit;
  }
  const methods = records
    .map(
      (record) =>
        termMethod(record) ??
        stringOf(
          museumProfile(record)["acquisition_method"] ??
            museumExt(record)?.["acquisition_method"]
        )
    )
    .filter((value): value is string => value !== null);
  if (methods.includes("donation") || methods.includes("gift")) return "gift";
  // A purchase made through a program whose works an open call selected.
  if (
    methods.includes("purchase") &&
    programTitles.some((title) => /keys and gates/iu.test(title))
  ) {
    return "openCall";
  }
  return null;
}

/** Clauses that describe the Museum's process, not the medium. */
const PROCESS_WORDING =
  /submission|not (?:yet )?(?:independently )?(?:established|verified)|pending|unverified|identity state|records a token hash/iu;

/**
 * The medium as a tombstone line: the record's first sentence, semicolon
 * clauses included, without the clauses that describe process ("identity
 * state …", "not yet verified"). Nothing after the first sentence; null when
 * nothing is left.
 */
export function mediumLine(medium: string | null): string | null {
  if (medium === null) return null;
  const sentence =
    medium
      .split(/(?<=\.)\s/u)[0]
      ?.trim()
      .replace(/\.$/u, "") ?? "";
  const kept = sentence
    .split(";")
    .map((clause) => clause.trim())
    .filter((clause) => clause !== "" && !PROCESS_WORDING.test(clause))
    .join("; ");
  if (kept === "") return null;
  return kept.charAt(0).toLocaleUpperCase("en-US") + kept.slice(1);
}
