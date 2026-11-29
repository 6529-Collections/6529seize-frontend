import { DEFAULT_LOCALE } from "@/i18n/locales";
import { compareLocalized } from "@/i18n/format";
import { asRecord } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import { museumProfile } from "./recordFields";
import { recordLinkHref } from "./sourceFiles";
import type { CataloguePublicHolding } from "./types";

/**
 * Public collections that hold an artist's work, read only from the artist
 * records (Museum #85, docs/public-entity-ontology.md): the entries of
 * `ext.6529networkmuseum.profile.practice.evidence_refs` with evidence class
 * D, a note starting "Public collection holding", an https or `ipfs://`
 * source and a label "Institution name, City: Work title".
 */

const HOLDING_NOTE = /^Public collection holding/u;

function holdingOf(entry: unknown): CataloguePublicHolding | null {
  const item = asRecord(entry);
  if (item?.["evidence_class"] !== "D") return null;
  const note = item["notes"] ?? item["note"];
  const href = recordLinkHref(item["uri"]);
  const label = item["label"];
  if (typeof note !== "string" || !HOLDING_NOTE.test(note.trim())) return null;
  if (href === null) return null;
  if (typeof label !== "string" || label.trim() === "") return null;
  const split = label.indexOf(": ");
  const institution = (split === -1 ? label : label.slice(0, split)).trim();
  const work = split === -1 ? null : label.slice(split + 2).trim() || null;
  return institution === "" ? null : { institution, work, href };
}

/** Holdings the records state, merged agent records included, A to Z by institution. */
export function publicCollectionsFor(
  records: readonly OnchainMuseumRecord[]
): CataloguePublicHolding[] {
  const seen = new Set<string>();
  return records
    .flatMap((record) => {
      const refs = asRecord(museumProfile(record)["practice"])?.[
        "evidence_refs"
      ];
      const list: unknown[] = Array.isArray(refs) ? refs : [];
      return list;
    })
    .map(holdingOf)
    .filter((holding): holding is CataloguePublicHolding => {
      if (holding === null) return false;
      const key = `${holding.institution}\u0000${holding.work ?? ""}\u0000${holding.href}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((left, right) =>
      compareLocalized(DEFAULT_LOCALE, left.institution, right.institution)
    );
}
