// Copied from 6529-Collections/6529-provenance-app src/linkedArt/vocab.ts at commit 1a749345783246e27b9795269459558f5f6ab036.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0

/**
 * The Getty AAT terms the Linked Art export uses. Each one is used in the Linked Art model for the
 * same purpose (https://linked.art/model/), with the label the model gives it.
 */
export interface LinkedArtType {
  id: string;
  type: "Type";
  _label: string;
  classified_as?: LinkedArtType[];
}

const aat = (n: string, label: string): LinkedArtType => ({
  id: `http://vocab.getty.edu/aat/${n}`,
  type: "Type",
  _label: label,
});

export const AAT = {
  primaryName: aat("300404670", "Primary Name"),
  accessionNumber: aat("300312355", "Accession Number"),
  sortValue: aat("300456575", "Sort Value"),
  description: aat("300435416", "Description"),
  briefText: aat("300418049", "Brief Text"),
  licenseStatement: aat("300435434", "Copyright/License Statement"),
  provenanceActivity: aat("300055863", "Provenance Activity"),
  acquisition: aat("300157782", "acquisition (collections management)"),
  exhibiting: aat("300054766", "Exhibiting"),
  exhibition: aat("300417531", "Exhibition"),
  collection: aat("300025976", "Collection"),
  curating: aat("300054277", "Curating"),
  publishing: aat("300054686", "Publishing"),
  digitalImage: aat("300215302", "Digital Image"),
} as const;

/** A statement type with Brief Text as its meta-type, as the model's statements carry. */
export function statementType(t: LinkedArtType): LinkedArtType {
  return { ...t, classified_as: [AAT.briefText] };
}

/**
 * Languages the Linked Art model names by AAT term. Any other language is named by its Library of
 * Congress ISO 639 URI, which exists for every two- and three-letter code.
 */
const AAT_LANGUAGES: Readonly<Record<string, { n: string; label: string }>> = {
  en: { n: "300388277", label: "English" },
  nl: { n: "300388256", label: "Dutch" },
};

export interface LinkedArtLanguage {
  id: string;
  type: "Language";
  _label: string;
}

/**
 * The Language for a BCP 47 tag, by its primary subtag. The Linked Art API's language reference
 * takes an id, a type and a label only, so a tag with more than a language, such as `en-GB`, keeps
 * its full form in the label: "English (en-GB)".
 */
export function language(tag: string): LinkedArtLanguage {
  const primary = tag.split("-")[0]!.toLowerCase();
  // An own property only: a tag such as `constructor` is a language the table does not list.
  const known = Object.prototype.hasOwnProperty.call(AAT_LANGUAGES, primary)
    ? AAT_LANGUAGES[primary]
    : undefined;
  const full = tag.toLowerCase() !== primary;
  if (known)
    return {
      id: `http://vocab.getty.edu/aat/${known.n}`,
      type: "Language",
      _label: full ? `${known.label} (${tag})` : known.label,
    };
  const list = primary.length === 2 ? "iso639-1" : "iso639-2";
  return {
    id: `http://id.loc.gov/vocabulary/${list}/${primary}`,
    type: "Language",
    _label: tag,
  };
}

/**
 * Where the profile's own terms (kinds, roles, outcomes, schemes) are defined: a 6529 namespace that
 * serves each term's page from IPFS. Up to v0.4.2 the base was
 * `https://github.com/6529-Collections/6529-provenance-app/blob/main/profile/docs/`, and an ID under
 * it names the same term as the one with this base and the same path.
 */
export const DEFAULT_TERM_BASE = "https://6529.io/provenance/terms/";
