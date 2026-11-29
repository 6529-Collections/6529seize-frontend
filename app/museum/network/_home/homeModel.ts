import type {
  AcquisitionPath,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueCounts,
  CatalogueDecision,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";

/**
 * Pure logic for the Museum's home page: which work leads, how the artists
 * are ordered, which museums also hold them, how acquisitions group by path,
 * and how amounts in wei read in ether. Nothing here holds copy.
 */

/** The four paths, in the order the home page draws them. */
const ACQUISITION_PATHS: readonly AcquisitionPath[] = [
  "gift",
  "communityPurchase",
  "memeCardFunding",
  "openCall",
];

type Compare = (left: string, right: string) => number;

/** Lower case, accents removed, spaces collapsed: "Sebastião" matches "Sebastiao". */
export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/\s+/gu, " ")
    .trim();
}

interface HeroPreference {
  readonly artist?: string;
  readonly title?: string;
}

/** The works the owner wants first, in order; normalized names. */
const HERO_PREFERENCES: readonly HeroPreference[] = [
  { artist: "gregory crewdson" },
  { artist: "sebastiao salgado" },
  { title: "chromie squiggle #6529" },
  { title: "century #31", artist: "casey reas" },
];

function matchesPreference(
  work: CatalogueWork,
  preference: HeroPreference
): boolean {
  if (
    preference.title !== undefined &&
    normalizeName(work.title) !== preference.title
  ) {
    return false;
  }
  if (
    preference.artist !== undefined &&
    !work.artists.some(
      (artist) => normalizeName(artist.label) === preference.artist
    )
  ) {
    return false;
  }
  return true;
}

/**
 * The work that opens the home page: the first work with an image from the
 * preference list, else the first work in the Collection with an image.
 */
export function pickHeroWork(catalogue: {
  readonly works: readonly CatalogueWork[];
}): CatalogueWork | null {
  const withImage = catalogue.works.filter((work) => work.image !== null);
  for (const preference of HERO_PREFERENCES) {
    const match = withImage.find((work) =>
      matchesPreference(work, preference)
    );
    if (match !== undefined) return match;
  }
  return withImage.find((work) => work.status === "inCollection") ?? null;
}

/** The artists who lead the list, in this order, when the records hold them. */
const LEADING_ARTISTS: readonly string[] = [
  "gregory crewdson",
  "sebastiao salgado",
  "joel meyerowitz",
  "alec soth",
  "guy bourdin",
  "casey reas",
  "vera molnar",
  "magnum photos",
  "xcopy",
];

interface OrderedArtists {
  readonly leading: readonly CatalogueArtist[];
  /** Everyone else, A to Z. */
  readonly rest: readonly CatalogueArtist[];
}

export function orderArtists(
  artists: readonly CatalogueArtist[],
  compare: Compare
): OrderedArtists {
  const leading = LEADING_ARTISTS.flatMap((name) => {
    const match = artists.find((artist) => normalizeName(artist.name) === name);
    return match === undefined ? [] : [match];
  });
  const leadingSet = new Set(leading);
  const rest = artists
    .filter((artist) => !leadingSet.has(artist))
    .sort((left, right) => compare(left.name, right.name));
  return { leading, rest };
}

interface InstitutionHolding {
  readonly name: string;
  readonly artists: readonly CatalogueArtist[];
}

/**
 * Public collections that also hold the artists' work, each with the
 * artists it holds; the most widely shared first, then A to Z.
 */
export function aggregateInstitutions(
  artists: readonly CatalogueArtist[],
  compare: Compare
): InstitutionHolding[] {
  const byKey = new Map<string, { name: string; artists: CatalogueArtist[] }>();
  for (const artist of artists) {
    for (const raw of artist.publicCollections) {
      const name = raw.trim();
      if (name === "") continue;
      const key = normalizeName(name);
      const entry = byKey.get(key) ?? { name, artists: [] };
      if (!entry.artists.includes(artist)) entry.artists.push(artist);
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()]
    .map((entry) => ({
      name: entry.name,
      artists: [...entry.artists].sort((left, right) =>
        compare(left.name, right.name)
      ),
    }))
    .sort(
      (left, right) =>
        right.artists.length - left.artists.length ||
        compare(left.name, right.name)
    );
}

interface PathGroup {
  readonly path: AcquisitionPath;
  readonly acquisitions: readonly CatalogueAcquisition[];
  /** The works these acquisitions brought, each once, in record order. */
  readonly works: readonly CatalogueWork[];
}

/** Acquisitions by path, always four groups in drawing order. */
export function groupByPath(
  acquisitions: readonly CatalogueAcquisition[]
): PathGroup[] {
  return ACQUISITION_PATHS.map((path) => {
    const onPath = acquisitions.filter(
      (acquisition) => acquisition.path === path
    );
    const seen = new Set<string>();
    const works: CatalogueWork[] = [];
    for (const acquisition of onPath) {
      for (const work of acquisition.works) {
        if (seen.has(work.id)) continue;
        seen.add(work.id);
        works.push(work);
      }
    }
    return { path, acquisitions: onPath, works };
  });
}

interface Thumbnails {
  readonly shown: readonly CatalogueWork[];
  /** Works on the path not shown as a thumbnail. */
  readonly more: number;
}

/** Up to `cap` works that have an image; the rest are counted. */
export function pathThumbnails(
  works: readonly CatalogueWork[],
  cap: number
): Thumbnails {
  const shown = works.filter((work) => work.image !== null).slice(0, cap);
  return { shown, more: works.length - shown.length };
}

const WEI_PER_ETHER = 10n ** 18n;

/**
 * An amount in wei (a decimal string) as ether, with at most
 * `maxFractionDigits` decimals, rounded half up and without trailing zeros.
 * A positive amount too small to show at that precision is written in full.
 * Null when the value is not a whole number of wei.
 */
export function weiToEther(
  wei: string | null,
  maxFractionDigits = 6
): string | null {
  if (wei === null) return null;
  const trimmed = wei.trim();
  if (!/^\d+$/u.test(trimmed)) return null;
  const value = BigInt(trimmed);
  const digits = Math.min(Math.max(Math.trunc(maxFractionDigits), 0), 18);
  const unit = 10n ** BigInt(18 - digits);
  let rounded = (value + unit / 2n) / unit;
  let scale = 10n ** BigInt(digits);
  let fractionDigits = digits;
  if (rounded === 0n && value > 0n) {
    rounded = value;
    scale = WEI_PER_ETHER;
    fractionDigits = 18;
  }
  const integer = rounded / scale;
  const fraction =
    fractionDigits === 0
      ? ""
      : (rounded % scale)
          .toString()
          .padStart(fractionDigits, "0")
          .replace(/0+$/u, "");
  return fraction === "" ? integer.toString() : `${integer}.${fraction}`;
}

/** Newest first; decisions without a date last, in record order. */
export function latestDecisions(
  decisions: readonly CatalogueDecision[],
  limit: number
): CatalogueDecision[] {
  return decisions
    .map((decision, index) => ({ decision, index }))
    .sort((left, right) => {
      const a = left.decision.date;
      const b = right.decision.date;
      if (a === b) return left.index - right.index;
      if (a === null) return 1;
      if (b === null) return -1;
      return a < b ? 1 : -1;
    })
    .slice(0, Math.max(limit, 0))
    .map((entry) => entry.decision);
}

export type HomeCountKey =
  | "worksInCollection"
  | "worksComing"
  | "artists"
  | "acquisitions"
  | "decisions"
  | "texts";

const HOME_COUNT_KEYS: readonly HomeCountKey[] = [
  "worksInCollection",
  "worksComing",
  "artists",
  "acquisitions",
  "decisions",
  "texts",
];

/** The figures the home page shows, only those above zero. */
export function homeCounts(
  counts: CatalogueCounts
): { readonly key: HomeCountKey; readonly value: number }[] {
  return HOME_COUNT_KEYS.flatMap((key) =>
    counts[key] > 0 ? [{ key, value: counts[key] }] : []
  );
}

/** Decisions by their address, to read a linked decision's facts. */
export function decisionsByHref(
  decisions: readonly CatalogueDecision[]
): ReadonlyMap<string, CatalogueDecision> {
  return new Map(decisions.map((decision) => [decision.href, decision]));
}
