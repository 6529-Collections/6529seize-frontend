import type { CatalogueTerm } from "./types";

/*
 * The preferred English labels of the Getty AAT terms the Museum's records
 * use, exactly as Getty's AAT gives them (read from Getty's own records on
 * 29 November 2026). A term not listed here is shown by its ID: the site
 * never writes a label of its own for a vocabulary term.
 */
const AAT_PREFIX = "http://vocab.getty.edu/aat/"; // NOSONAR -- S5332: a vocabulary identifier, never fetched

const AAT_LABELS: Readonly<Record<string, string>> = {
  "300025103": "artists (visual artists)",
  "300025492": "authors",
  "300025687": "photographers",
  "300027349": "series (object groupings)",
  "300046300": "photographs",
  "300133025": "works of art",
  "300215302": "digital images",
  "300264578": "Web pages (documents)",
  "300266042": "generative art",
  "300386810": "digital art (visual works)",
  "300411308": "lots (object groupings)",
  "300417637": "gift (method of acquisition)",
  "300417642": "purchase (method of acquisition)",
  "300444149": "non-fungible tokens",
  "300460383": "datasets",
};

/** A Getty AAT term URI as a term, with Getty's label when the site holds it; null for anything else. */
export function aatTerm(uri: string): CatalogueTerm | null {
  const match = /^https?:\/\/vocab\.getty\.edu\/(?:page\/)?aat\/(\d+)$/u.exec(
    uri.trim()
  );
  if (match === null) return null;
  const id = match[1]!;
  return {
    uri: `${AAT_PREFIX}${id}`,
    id,
    label: AAT_LABELS[id] ?? null,
    href: `https://vocab.getty.edu/page/aat/${id}`,
  };
}

const AUTHORITIES = {
  ulan: {
    prefixes: [
      "http://vocab.getty.edu/ulan/", // NOSONAR -- S5332: a vocabulary identifier, never fetched
      "https://vocab.getty.edu/ulan/",
      "http://vocab.getty.edu/page/ulan/", // NOSONAR -- S5332: a vocabulary identifier, never fetched
      "https://vocab.getty.edu/page/ulan/",
    ],
    id: /^\d+$/u,
    uri: (id: string) => `http://vocab.getty.edu/ulan/${id}`, // NOSONAR -- S5332: a vocabulary identifier, never fetched
    href: (id: string) => `https://vocab.getty.edu/page/ulan/${id}`,
  },
  wikidata: {
    prefixes: [
      "http://www.wikidata.org/entity/", // NOSONAR -- S5332: a vocabulary identifier, never fetched
      "https://www.wikidata.org/entity/",
      "https://www.wikidata.org/wiki/",
    ],
    id: /^Q\d+$/u,
    uri: (id: string) => `http://www.wikidata.org/entity/${id}`, // NOSONAR -- S5332: a vocabulary identifier, never fetched
    href: (id: string) => `https://www.wikidata.org/wiki/${id}`,
  },
} as const;

/** A Getty ULAN or Wikidata identifier, or its URI, as a term linked to its authority record. */
export function authorityTerm(
  scheme: keyof typeof AUTHORITIES,
  value: string
): CatalogueTerm | null {
  const authority = AUTHORITIES[scheme];
  const text = value.trim();
  const prefix = authority.prefixes.find((item) => text.startsWith(item));
  const id = prefix === undefined ? text : text.slice(prefix.length);
  return authority.id.test(id)
    ? { uri: authority.uri(id), id, label: null, href: authority.href(id) }
    : null;
}
