import { decisionTitle } from "@/components/museum/catalogue/decisionName";
import { museumDecision } from "@/components/museum/catalogue/museumText";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import type { ReactNode } from "react";

/** The kinds search looks through, in the order the page lists them. */
export const SEARCH_KINDS = [
  "works",
  "artists",
  "organizations",
  "acquisitions",
  "series",
  "decisions",
  "policies",
  "essays",
  "about",
] as const;

export type SearchKind = (typeof SEARCH_KINDS)[number];

export interface SearchHit {
  readonly href: string;
  readonly title: ReactNode;
  /** Artists and date for a work; dates for an artist; otherwise null. */
  readonly detail: string | null;
}

export interface SearchGroup {
  readonly kind: SearchKind;
  readonly hits: readonly SearchHit[];
}

export type SearchableCatalogue = Pick<
  Catalogue,
  | "works"
  | "artists"
  | "acquisitions"
  | "series"
  | "decisions"
  | "policies"
  | "essays"
  | "aboutTexts"
>;

/** The longest query search reads; the rest is ignored. */
const MAX_QUERY_LENGTH = 200;

/** Lower case, without accents, single spaces: "Café  Ré" → "cafe re". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replaceAll(/\p{M}+/gu, "")
    .toLowerCase()
    .replaceAll(/\s+/gu, " ")
    .trim();
}

/** The query as given in `?q=`, trimmed and bounded; "" when absent. */
export function searchQueryOf(
  value: string | readonly string[] | undefined
): string {
  const first = typeof value === "string" ? value : value?.[0];
  return (first ?? "").trim().slice(0, MAX_QUERY_LENGTH);
}

interface Candidate {
  readonly hit: SearchHit;
  /** Matched against the query's words. */
  readonly title: string;
  readonly also: readonly (string | null)[];
}

/**
 * 0 for an exact title, 1 for a title that starts with the query, 2 for a
 * title that holds every word, 3 for a match elsewhere (an artist's name on
 * a work, an object number), null for no match.
 */
function rank(
  candidate: Candidate,
  query: string,
  words: readonly string[]
): number | null {
  const title = normalizeSearchText(candidate.title);
  const haystack = [
    title,
    ...candidate.also.map((value) => normalizeSearchText(value ?? "")),
  ].join(" \u0000 ");
  if (!words.every((word) => haystack.includes(word))) return null;
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  if (words.every((word) => title.includes(word))) return 2;
  return 3;
}

function match(
  candidates: readonly Candidate[],
  query: string,
  words: readonly string[]
): SearchHit[] {
  return candidates
    .map((candidate, index) => ({
      candidate,
      index,
      rank: rank(candidate, query, words),
    }))
    .filter(
      (entry): entry is { candidate: Candidate; index: number; rank: number } =>
        entry.rank !== null
    )
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.candidate.hit);
}

function joined(values: readonly (string | null)[]): string | null {
  const present = values.filter(
    (value): value is string => value !== null && value !== ""
  );
  return present.length === 0 ? null : present.join(", ");
}

/**
 * Searches the catalogue by name: works by title, artist and object number;
 * artists and organizations by name; acquisitions by title and accession
 * number; series, decisions, policies, essays and About texts by title.
 * Every word of the query must appear. Groups with no hits are left out.
 */
export function searchCatalogue(
  catalogue: SearchableCatalogue,
  rawQuery: string
): SearchGroup[] {
  const query = normalizeSearchText(rawQuery.slice(0, MAX_QUERY_LENGTH));
  if (query === "") return [];
  const words = query.split(" ");

  const people = catalogue.artists.filter((artist) => !artist.isOrganization);
  const organizations = catalogue.artists.filter(
    (artist) => artist.isOrganization
  );
  const artistCandidate = (
    artist: (typeof catalogue.artists)[number]
  ): Candidate => ({
    hit: {
      href: artist.href,
      title: artist.name,
      detail: artist.nationalityAndDates,
    },
    title: artist.name,
    also: [],
  });

  const candidates: Readonly<Record<SearchKind, readonly Candidate[]>> = {
    works: catalogue.works.map((work) => {
      const artists = work.artists.map((artist) => artist.label);
      return {
        hit: {
          href: work.href,
          title: work.title,
          detail: joined([...artists, work.date]),
        },
        title: work.title,
        also: [...artists, work.objectNumber],
      };
    }),
    artists: people.map(artistCandidate),
    organizations: organizations.map(artistCandidate),
    acquisitions: catalogue.acquisitions.map((acquisition) => ({
      hit: { href: acquisition.href, title: acquisition.title, detail: null },
      title: acquisition.title,
      also: [acquisition.accessionNumber],
    })),
    series: catalogue.series.map((series) => ({
      hit: {
        href: series.href,
        title: series.title,
        detail: joined(series.artists.map((artist) => artist.label)),
      },
      title: series.title,
      also: series.artists.map((artist) => artist.label),
    })),
    decisions: catalogue.decisions.map((decision) => ({
      hit: {
        href: decision.href,
        title:
          decision.titled === false
            ? museumDecision(decision, true)
            : decision.title,
        detail: null,
      },
      // Keep matching the source index even when the displayed date changes.
      title: decisionTitle(decision),
      also: [],
    })),
    policies: catalogue.policies.map((policy) => ({
      hit: { href: policy.href, title: policy.title, detail: null },
      title: policy.title,
      also: [],
    })),
    essays: catalogue.essays.map((essay) => ({
      hit: { href: essay.href, title: essay.title, detail: null },
      title: essay.title,
      also: [],
    })),
    about: catalogue.aboutTexts.map((text) => ({
      hit: { href: text.href, title: text.title, detail: null },
      title: text.title,
      also: [],
    })),
  };

  return SEARCH_KINDS.map((kind) => ({
    kind,
    hits: match(candidates[kind], query, words),
  })).filter((group) => group.hits.length > 0);
}
