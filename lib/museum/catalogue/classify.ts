import { bodyOf, bodyText, museumExt } from "@/lib/museum/onchain/fields";
import { entityKind, museumProfile, oldRoute, stringOf, type Rec } from "./recordFields";
import type { AcquisitionPath } from "./types";

/* ----------------------------------------------------------- classifiers */

type SetRole = "collection" | "acquisition" | "series" | "exhibition" | null;

const AAT_SERIES = new Set([
  "http://vocab.getty.edu/aat/300027349", // series (object groupings)
  "http://vocab.getty.edu/aat/300387316",
]);

export function setRole(record: Rec): SetRole {
  const kind = entityKind(record);
  if (kind === "exhibition") return "exhibition";
  const route = oldRoute(record);
  if (kind === "collection") {
    if (route === "/museum/network/collection") return "collection";
    if (route?.startsWith("/museum/network/projects/") === true) return "series";
    const label = stringOf(bodyText(record, "label")) ?? "";
    return /permanent collection/iu.test(label) ? "collection" : "series";
  }
  if (kind !== "set") return null;
  const classified = bodyOf(record)["classified_as"];
  const classes = Array.isArray(classified) ? classified.map(String) : [];
  if (classes.some((value) => AAT_SERIES.has(value))) return "series";
  const role = stringOf(museumProfile(record)["set_role"] ?? bodyOf(record)["set_role"]);
  if (role === "series") return "series";
  return "acquisition";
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

/** The path an acquisition took, from its records. */
export function pathOf(records: readonly Rec[], programTitles: readonly string[]): AcquisitionPath | null {
  for (const record of records) {
    const explicit = explicitPathOf(record);
    if (explicit !== null) return explicit;
  }
  const methods = records
    .map((record) =>
      stringOf(museumProfile(record)["acquisition_method"] ?? museumExt(record)?.["acquisition_method"])
    )
    .filter((value): value is string => value !== null);
  if (methods.includes("donation") || methods.includes("gift")) return "gift";
  // A purchase made through a program whose works an open call selected.
  if (methods.includes("purchase") && programTitles.some((title) => /keys and gates/iu.test(title))) {
    return "openCall";
  }
  return null;
}

/**
 * The medium as a tombstone line: the record's first clause, when it reads as
 * a medium ("On-chain generative software …", "Photograph"). Process notes
 * that follow it ("Determinism … has not yet been independently verified")
 * stay in the record.
 */
export function mediumLine(medium: string | null): string | null {
  if (medium === null) return null;
  const first = medium.split(/(?<=\.)\s|;/u)[0]?.trim().replace(/\.$/u, "") ?? "";
  if (first === "" || /submission|not (?:yet )?(?:established|verified)|pending|unverified/iu.test(first)) {
    return null;
  }
  return first.charAt(0).toLocaleUpperCase("en-US") + first.slice(1);
}
