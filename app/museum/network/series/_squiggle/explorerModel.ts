import {
  communityTraits,
  dnaKey,
  type CommunityTrait,
} from "@/lib/museum/squiggle/communityTraits";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { DAY_ZERO_END, DAY_ZERO_START } from "@/lib/museum/squiggle/facts";
import {
  discHue,
  SQUIGGLE_TYPES,
  squiggleParams,
  type SquiggleParams,
  type SquiggleType,
} from "@/lib/museum/squiggle/script";
import {
  indexHash,
  type SquiggleIndex,
  type SquigglePhase,
} from "@/lib/museum/squiggle/tokenSet";
import {
  officialTraits,
  SQUIGGLE_SPECTRUMS,
  type OfficialTraits,
  type SquiggleSpectrum,
} from "@/lib/museum/squiggle/traits";

/** One Squiggle as the explorer filters and draws it. */
export interface SquiggleRow {
  readonly id: number;
  readonly hash: string;
  readonly params: SquiggleParams;
  readonly traits: OfficialTraits;
  /** The colour band (0 to 11) of the line's first disc. */
  readonly startBand: number;
  readonly minted: number;
  readonly phase: SquigglePhase;
  /** SquiggleDAO's names that follow from the hash and the mint. */
  readonly community: readonly CommunityTrait[];
}

/** Twelve bands of the script's 0–255 hue, each with its middle hue. */
export const HUE_BANDS = 12;
function hueBand(hue: number): number {
  return Math.min(HUE_BANDS - 1, Math.floor((hue / 255) * HUE_BANDS));
}
export function bandMiddleHue(band: number): number {
  return ((band + 0.5) * 255) / HUE_BANDS;
}

export function buildRows(index: SquiggleIndex): SquiggleRow[] {
  const base = [];
  const groups = new Map<string, number>();
  for (let id = 0; id < index.minted.length; id++) {
    const hash = indexHash(index, id);
    const params = squiggleParams(hash);
    const traits = officialTraits(params);
    const minted = index.minted[id]!;
    const key = dnaKey(traits);
    groups.set(key, (groups.get(key) ?? 0) + 1);
    base.push({
      id,
      hash,
      params,
      traits,
      key,
      startBand: hueBand(discHue(params, 0)),
      minted,
      phase: (index.phases[id] === "r"
        ? "reserved"
        : "public") as SquigglePhase,
      community: communityTraits(
        id,
        params,
        traits,
        minted >= DAY_ZERO_START && minted < DAY_ZERO_END
      ),
    });
  }
  return base.map(({ key, community, ...row }) => {
    const size = groups.get(key) ?? 1;
    const names: CommunityTrait[] = [...community];
    if (size === 2) names.push("Twin");
    if (size === 3) names.push("Triplet");
    return { ...row, community: names };
  });
}

/** SquiggleDAO's computable names, in the order its Trait Explorer lists them. */
export const COMMUNITY_TRAIT_NAMES: readonly CommunityTrait[] = [
  "Hyper Normal",
  "Hyper Slinky",
  "Hyper Fuzzy",
  "Hyper Ribbed",
  "Hyper Bold",
  "Hyper Pipe",
  "Double Spectrum",
  "Triple Spectrum",
  "Rainbow Spectrum",
  "Full Fuzzy",
  "Double Fuzzy",
  "Triple Fuzzy",
  "Rainbow Fuzzy",
  "Rainbow Slinky",
  "Rainbow Ribbed",
  "Rainbow Bold",
  "Rainbow Pipe",
  "Rainbow Shorty",
  "Monochrome",
  "Normal Monochrome",
  "Perfect Normal Monochrome",
  "XL",
  "Tall",
  "Two Percent",
  "Three Percent",
  "Five Percent",
  "Twin",
  "Triplet",
  "Single Digit",
  "Double Digit",
  "Triple Digit",
  "Day Zero",
  "Harmonic",
  "Ghost",
  "Midnight Ghost",
  "CS5",
  "CS Below 10",
];

export type SortOrder = "token" | "token-desc" | "minted" | "minted-desc";
export const SORT_ORDERS: readonly SortOrder[] = [
  "token",
  "token-desc",
  "minted",
  "minted-desc",
];

export interface Filters {
  /** Digits a token number starts with; "" for any. */
  readonly number: string;
  readonly types: ReadonlySet<SquiggleType>;
  readonly spectrums: ReadonlySet<SquiggleSpectrum>;
  readonly direction: "Forward" | "Reverse" | null;
  readonly phase: SquigglePhase | null;
  readonly bands: ReadonlySet<number>;
  readonly segments: ReadonlySet<number>;
  readonly names: ReadonlySet<CommunityTrait>;
  /** Inclusive UTC days, `YYYY-MM-DD`; null for open. */
  readonly from: string | null;
  readonly to: string | null;
  readonly sort: SortOrder;
}

export const NO_FILTERS: Filters = {
  number: "",
  types: new Set(),
  spectrums: new Set(),
  direction: null,
  phase: null,
  bands: new Set(),
  segments: new Set(),
  names: new Set(),
  from: null,
  to: null,
  sort: "token",
};

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

function list(value: string | null): string[] {
  return value === null || value === ""
    ? []
    : value.split(",").filter((part) => part !== "");
}

/** Filters from an address's query; unknown values are dropped. */
export function parseFilters(query: URLSearchParams): Filters {
  const number = (query.get("number") ?? "").replace(/\D/gu, "").slice(0, 4);
  const types = new Set(
    list(query.get("type")).filter((value): value is SquiggleType =>
      (SQUIGGLE_TYPES as readonly string[]).includes(value)
    )
  );
  const spectrums = new Set(
    list(query.get("spectrum")).filter((value): value is SquiggleSpectrum =>
      (SQUIGGLE_SPECTRUMS as readonly string[]).includes(value)
    )
  );
  const directionValue = query.get("direction");
  const phaseValue = query.get("phase");
  const bands = new Set(
    list(query.get("colour"))
      .map(Number)
      .filter((band) => Number.isInteger(band) && band >= 0 && band < HUE_BANDS)
  );
  const segments = new Set(
    list(query.get("segments"))
      .map(Number)
      .filter((value) => Number.isInteger(value) && value >= 12 && value <= 20)
  );
  const names = new Set(
    list(query.get("names")).filter((value): value is CommunityTrait =>
      (COMMUNITY_TRAIT_NAMES as readonly string[]).includes(value)
    )
  );
  const from = query.get("from");
  const to = query.get("to");
  const sort = query.get("sort");
  return {
    number,
    types,
    spectrums,
    direction:
      directionValue === "Forward" || directionValue === "Reverse"
        ? directionValue
        : null,
    phase:
      phaseValue === "public" || phaseValue === "reserved" ? phaseValue : null,
    bands,
    segments,
    names,
    from: from !== null && DAY.test(from) ? from : null,
    to: to !== null && DAY.test(to) ? to : null,
    sort: (SORT_ORDERS as readonly string[]).includes(sort ?? "")
      ? (sort as SortOrder)
      : "token",
  };
}

/** The query that gives back `filters`; empty filters leave nothing. */
export function filtersToQuery(filters: Filters): string {
  const query = new URLSearchParams();
  if (filters.number !== "") query.set("number", filters.number);
  if (filters.types.size > 0) {
    query.set(
      "type",
      SQUIGGLE_TYPES.filter((type) => filters.types.has(type)).join(",")
    );
  }
  if (filters.spectrums.size > 0) {
    query.set(
      "spectrum",
      SQUIGGLE_SPECTRUMS.filter((value) => filters.spectrums.has(value)).join(
        ","
      )
    );
  }
  if (filters.direction !== null) query.set("direction", filters.direction);
  if (filters.phase !== null) query.set("phase", filters.phase);
  if (filters.bands.size > 0) {
    query.set("colour", [...filters.bands].sort((a, b) => a - b).join(","));
  }
  if (filters.segments.size > 0) {
    query.set(
      "segments",
      [...filters.segments].sort((a, b) => a - b).join(",")
    );
  }
  if (filters.names.size > 0) {
    query.set(
      "names",
      COMMUNITY_TRAIT_NAMES.filter((name) => filters.names.has(name)).join(",")
    );
  }
  if (filters.from !== null) query.set("from", filters.from);
  if (filters.to !== null) query.set("to", filters.to);
  if (filters.sort !== "token") query.set("sort", filters.sort);
  return query.toString();
}

/** The explorer's address with `filters` set, the rest left open. */
export function explorerHref(filters: Partial<Filters>): string {
  const query = filtersToQuery({ ...NO_FILTERS, ...filters });
  const room = squiggleRoutes.room("squiggles");
  return query === "" ? room : `${room}?${query}`;
}

/** How many filters are set (the sort order is not a filter). */
export function activeFilterCount(filters: Filters): number {
  return (
    (filters.number === "" ? 0 : 1) +
    filters.types.size +
    filters.spectrums.size +
    (filters.direction === null ? 0 : 1) +
    (filters.phase === null ? 0 : 1) +
    filters.bands.size +
    filters.segments.size +
    filters.names.size +
    (filters.from === null ? 0 : 1) +
    (filters.to === null ? 0 : 1)
  );
}

/** A UTC day's first second, or null. */
function dayStart(day: string | null): number | null {
  if (day === null) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(time) ? null : time / 1000;
}

type Facet =
  | "number"
  | "types"
  | "spectrums"
  | "direction"
  | "phase"
  | "bands"
  | "segments"
  | "names"
  | "dates";

/** Each facet's test: true when the row passes that filter. */
const FACET_TESTS: Readonly<
  Record<Facet, (row: SquiggleRow, filters: Filters) => boolean>
> = {
  number: (row, filters) =>
    filters.number === "" || String(row.id).startsWith(filters.number),
  types: (row, filters) =>
    filters.types.size === 0 || filters.types.has(row.traits.type),
  spectrums: (row, filters) =>
    filters.spectrums.size === 0 || filters.spectrums.has(row.traits.spectrum),
  direction: (row, filters) =>
    filters.direction === null ||
    row.traits.colorDirection === filters.direction,
  phase: (row, filters) =>
    filters.phase === null || row.phase === filters.phase,
  bands: (row, filters) =>
    filters.bands.size === 0 || filters.bands.has(row.startBand),
  segments: (row, filters) =>
    filters.segments.size === 0 || filters.segments.has(row.traits.segments),
  names: (row, filters) =>
    filters.names.size === 0 ||
    row.community.some((name) => filters.names.has(name)),
  dates: (row, filters) => {
    const from = dayStart(filters.from);
    const to = dayStart(filters.to);
    if (from !== null && row.minted < from) return false;
    if (to !== null && row.minted >= to + 86_400) return false;
    return true;
  },
};

/** The facets in the order they are tested. */
const FACETS: readonly Facet[] = [
  "number",
  "types",
  "spectrums",
  "direction",
  "phase",
  "bands",
  "segments",
  "names",
  "dates",
];

/** Whether a row passes every filter except `skip`. */
export function matches(
  row: SquiggleRow,
  filters: Filters,
  skip: Facet | null = null
): boolean {
  return FACETS.every(
    (facet) => facet === skip || FACET_TESTS[facet](row, filters)
  );
}

export function applyFilters(
  rows: readonly SquiggleRow[],
  filters: Filters
): SquiggleRow[] {
  const found = rows.filter((row) => matches(row, filters));
  switch (filters.sort) {
    case "token-desc":
      return found.reverse();
    case "minted":
      return found.sort((a, b) => a.minted - b.minted || a.id - b.id);
    case "minted-desc":
      return found.sort((a, b) => b.minted - a.minted || b.id - a.id);
    case "token":
      return found;
  }
}

/** For one facet, how many rows each value would show with the rest set. */
export function facetCounts<K>(
  rows: readonly SquiggleRow[],
  filters: Filters,
  facet: Facet,
  key: (row: SquiggleRow) => K
): Map<K, number> {
  const counts = new Map<K, number>();
  for (const row of rows) {
    if (!matches(row, filters, facet)) continue;
    const value = key(row);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

/** `filters` with `value` added to or taken from the set `facet`. */
export function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
