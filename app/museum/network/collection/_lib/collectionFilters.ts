import "@/i18n/namespaces/museum-catalogue";
import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueLink,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";

const sourceLocale = DEFAULT_LOCALE;

/** The Collection's filters, in the order the form shows them. */
export const COLLECTION_FILTER_KEYS = [
  "artist",
  "series",
  "acquisition",
  "medium",
  "date",
] as const;

export type CollectionFilterKey = (typeof COLLECTION_FILTER_KEYS)[number];

export interface CollectionFilterOption {
  /** The value in the address: a slug, a medium, a year or a decade. */
  readonly value: string;
  readonly label: string;
}

export interface CollectionFilter {
  readonly key: CollectionFilterKey;
  readonly options: readonly CollectionFilterOption[];
}

/** The filters the works support, and whether the Coming toggle applies. */
interface CollectionFilters {
  /** Only the filters with two or more options: the ones the form shows. */
  readonly filters: readonly CollectionFilter[];
  /**
   * Every filter with an option, shown or not. A link may choose the one
   * acquisition the Collection has, whose filter the form doesn't show.
   */
  readonly known: readonly CollectionFilter[];
  /** True when some works are coming and some are not. */
  readonly coming: boolean;
}

export type CollectionQuery = Readonly<
  Record<CollectionFilterKey, string | null>
> & { readonly coming: boolean };

export type CollectionSearchParams = Readonly<
  Record<string, string | string[] | undefined>
>;

/**
 * The slug at the end of a Museum address, such as `casey-reas` for
 * `/museum/network/artists/casey-reas`.
 */
export function slugOfHref(href: string): string {
  const path = href.split(/[?#]/u)[0] ?? "";
  const segment = path.replace(/\/+$/u, "").split("/").at(-1) ?? "";
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * The works the Collection lists: those in it and those coming to it. A
 * work with no status (an open-call selection the Museum has not acquired)
 * or one only proposed is not a holding; it appears on its acquisition's page.
 */
export function collectionWorks(
  works: readonly CatalogueWork[]
): CatalogueWork[] {
  return works.filter(
    (work) => work.status === "inCollection" || work.status === "coming"
  );
}

/** How many filters the visitor chose, the Coming toggle included. */
export function activeFilterCount(query: CollectionQuery): number {
  return (
    (query.coming ? 1 : 0) +
    COLLECTION_FILTER_KEYS.filter((key) => query[key] !== null).length
  );
}

/** The first four-digit year in a display date ("2021", "c. 1952"). */
export function yearOf(date: string | null): number | null {
  if (date === null) return null;
  const match = /(?<!\d)(\d{4})(?!\d)/u.exec(date);
  return match?.[1] === undefined ? null : Number(match[1]);
}

/**
 * A medium as one filter value: its first clause, so a medium with a
 * qualifying clause after a semicolon groups with its plain form.
 */
export function mediumKey(medium: string | null): string | null {
  if (medium === null) return null;
  const key = (medium.split(";")[0] ?? "").trim().replace(/[.,]+$/u, "");
  return key === "" ? null : key;
}

/** Above this many distinct years, the date filter offers decades. */
const MAX_YEAR_OPTIONS = 12;

function decadeOf(year: number): number {
  return Math.floor(year / 10) * 10;
}

function linkOptions(
  links: readonly CatalogueLink[]
): CollectionFilterOption[] {
  const byValue = new Map<string, string>();
  for (const link of links) {
    const value = slugOfHref(link.href);
    if (value !== "" && !byValue.has(value)) byValue.set(value, link.label);
  }
  return [...byValue]
    .map(([value, label]) => ({ value, label }))
    .sort((left, right) =>
      compareLocalized(sourceLocale, left.label, right.label)
    );
}

function mediumOptions(
  works: readonly CatalogueWork[]
): CollectionFilterOption[] {
  const keys = new Set<string>();
  for (const work of works) {
    const key = mediumKey(work.medium);
    if (key !== null) keys.add(key);
  }
  return [...keys]
    .sort((left, right) => compareLocalized(sourceLocale, left, right))
    .map((key) => ({ value: key, label: key }));
}

function dateOptions(
  works: readonly CatalogueWork[]
): CollectionFilterOption[] {
  const years = [
    ...new Set(
      works
        .map((work) => yearOf(work.date))
        .filter((year): year is number => year !== null)
    ),
  ].sort((left, right) => left - right);
  if (years.length <= MAX_YEAR_OPTIONS) {
    return years.map((year) => ({ value: String(year), label: String(year) }));
  }
  const decades = [...new Set(years.map(decadeOf))];
  return decades.map((decade) => ({
    value: `${decade}s`,
    label: t(sourceLocale, "museum.catalogue.collection.filter.decade", {
      decade: String(decade),
    }),
  }));
}

/** The filters the works support. A filter with fewer than two options is left out. */
export function collectionFilters(
  works: readonly CatalogueWork[]
): CollectionFilters {
  const candidates: CollectionFilter[] = [
    {
      key: "artist",
      options: linkOptions(works.flatMap((work) => work.artists)),
    },
    {
      key: "series",
      options: linkOptions(works.flatMap((work) => work.series)),
    },
    {
      key: "acquisition",
      options: linkOptions(
        works.flatMap((work) =>
          work.acquisition === null ? [] : [work.acquisition]
        )
      ),
    },
    { key: "medium", options: mediumOptions(works) },
    { key: "date", options: dateOptions(works) },
  ];
  const comingCount = works.filter((work) => work.status === "coming").length;
  return {
    filters: candidates.filter((filter) => filter.options.length >= 2),
    known: candidates.filter((filter) => filter.options.length >= 1),
    coming: comingCount > 0 && comingCount < works.length,
  };
}

function firstValue(value: string | string[] | undefined): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return first === undefined || first === "" ? null : first;
}

/**
 * The filters a visitor chose, from the address. A value that is not one of
 * a filter's options (shown or not) is left out of the query;
 * `hasUnavailableFilter` tells the page to say that no work matches it.
 */
export function parseCollectionQuery(
  params: CollectionSearchParams,
  available: CollectionFilters
): CollectionQuery {
  const chosen = (key: CollectionFilterKey): string | null => {
    const value = firstValue(params[key]);
    const filter = available.known.find((item) => item.key === key);
    return value !== null &&
      filter?.options.some((option) => option.value === value) === true
      ? value
      : null;
  };
  return {
    artist: chosen("artist"),
    series: chosen("series"),
    acquisition: chosen("acquisition"),
    medium: chosen("medium"),
    date: chosen("date"),
    coming: available.coming && firstValue(params["coming"]) === "1",
  };
}

/**
 * True when the address asks for a filter value the Collection does not
 * offer (an acquisition with no work in the Collection, say): no work
 * matches it, so the page says so instead of dropping it silently.
 */
export function hasUnavailableFilter(
  params: CollectionSearchParams,
  query: CollectionQuery
): boolean {
  return COLLECTION_FILTER_KEYS.some(
    (key) => firstValue(params[key]) !== null && query[key] === null
  );
}

export function hasActiveFilters(query: CollectionQuery): boolean {
  return (
    query.coming || COLLECTION_FILTER_KEYS.some((key) => query[key] !== null)
  );
}

function matchesDate(work: CatalogueWork, value: string): boolean {
  const year = yearOf(work.date);
  if (year === null) return false;
  const decade = /^(\d{4})s$/u.exec(value)?.[1];
  return decade === undefined
    ? String(year) === value
    : decadeOf(year) === Number(decade);
}

function hasLink(links: readonly CatalogueLink[], slug: string): boolean {
  return links.some((link) => slugOfHref(link.href) === slug);
}

/** The works that match every chosen filter. */
export function filterWorks(
  works: readonly CatalogueWork[],
  query: CollectionQuery
): CatalogueWork[] {
  return works.filter(
    (work) =>
      (query.artist === null || hasLink(work.artists, query.artist)) &&
      (query.series === null || hasLink(work.series, query.series)) &&
      (query.acquisition === null ||
        (work.acquisition !== null &&
          slugOfHref(work.acquisition.href) === query.acquisition)) &&
      (query.medium === null || mediumKey(work.medium) === query.medium) &&
      (query.date === null || matchesDate(work, query.date)) &&
      (!query.coming || work.status === "coming")
  );
}

/** A stable key for the chosen filters, so the form resets when they change. */
export function queryKey(query: CollectionQuery): string {
  return [
    ...COLLECTION_FILTER_KEYS.map((key) => `${key}=${query[key] ?? ""}`),
    `coming=${query.coming ? "1" : ""}`,
  ].join("&");
}

/** "29 works", "1 work", or "3 of 29 works" when filters are chosen. */
export function collectionCountText(
  shown: number,
  total: number,
  filtered: boolean,
  formatNumber: (value: number) => string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (filtered) {
    return t(locale, "museum.catalogue.collection.countFiltered", {
      shown: formatNumber(shown),
      total: formatNumber(total),
    });
  }
  return total === 1
    ? t(locale, "museum.catalogue.collection.countOne")
    : t(locale, "museum.catalogue.collection.count", {
        count: formatNumber(total),
      });
}
