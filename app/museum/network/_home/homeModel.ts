import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type {
  AcquisitionPath,
  Catalogue,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueDecision,
  CataloguePublicHolding,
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

/** The hero frame's proportions, width over height. */
export const HERO_FRAME_RATIO = 3 / 2;
/** The fewest pixels across the hero frame that keep a still sharp in it. */
const HERO_MIN_WIDTH = 1600;

/**
 * The works the home page's hero shows: works in the Collection whose image
 * is the work itself, a still (no video, HTML page or live generator plays
 * in its place), of any shape, with enough pixels to fill the frame
 * sharply. A square or portrait still sits centred on black in the same
 * frame. Record order.
 */
export function heroWorks(works: readonly CatalogueWork[]): CatalogueWork[] {
  return works.filter((work) => {
    const { image } = work;
    if (work.status !== "inCollection" || image === null) return false;
    if (work.playable !== null || work.liveView !== null) return false;
    const largest = image.derivatives.at(-1);
    if (largest === undefined) return false;
    // The width the frame shows it at: its own, or its height at the
    // frame's proportions when it is narrower than the frame.
    const filled = Math.min(largest.width, largest.height * HERO_FRAME_RATIO);
    return filled >= HERO_MIN_WIDTH;
  });
}

/** One key per acquisition; a work with none stands alone. */
function acquisitionKey(work: CatalogueWork): string {
  return work.acquisition?.href ?? `work:${work.id}`;
}

/**
 * The order one visit shows the hero's works in, so each visit opens on a
 * different work. Each next work comes from an acquisition drawn at random,
 * every acquisition with works left equally likely, so a large gift does
 * not crowd out the others; then from a work drawn at random within it.
 * The acquisition just shown is passed over while another has works left.
 * `random` returns a number in [0, 1), as `Math.random` does.
 */
export function visitOrder(
  works: readonly CatalogueWork[],
  random: () => number
): CatalogueWork[] {
  const byAcquisition = new Map<string, CatalogueWork[]>();
  for (const work of works) {
    const key = acquisitionKey(work);
    byAcquisition.set(key, [...(byAcquisition.get(key) ?? []), work]);
  }
  const draw = (count: number) =>
    Math.min(Math.floor(random() * count), count - 1);
  const order: CatalogueWork[] = [];
  let previous: string | null = null;
  while (order.length < works.length) {
    const left = [...byAcquisition].filter(([, list]) => list.length > 0);
    const others = left.filter(([key]) => key !== previous);
    const choices = others.length > 0 ? others : left;
    const chosen = choices[draw(choices.length)];
    if (chosen === undefined) break;
    const [key, list] = chosen;
    const [work] = list.splice(draw(list.length), 1);
    if (work !== undefined) order.push(work);
    previous = key;
  }
  return order;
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
  "xcopy",
];

/**
 * The artists the home page lists: those with at least one work in the
 * Collection or coming. An open call's picks (no status) do not make their
 * artists Collection artists; the Artists page still lists everyone.
 */
export function collectionArtists(
  artists: readonly CatalogueArtist[]
): CatalogueArtist[] {
  return artists.filter((artist) =>
    artist.works.some(
      (work) => work.status === "inCollection" || work.status === "coming"
    )
  );
}

interface OrderedArtists {
  readonly leading: readonly CatalogueArtist[];
  /** Everyone else: people A to Z, then organizations A to Z. */
  readonly rest: readonly CatalogueArtist[];
}

/**
 * People lead; an organization (a photo agency, a studio) is never among
 * the leading names and follows every person in the list.
 */
export function orderArtists(
  artists: readonly CatalogueArtist[],
  compare: Compare
): OrderedArtists {
  const people = artists.filter((artist) => !artist.isOrganization);
  const leading = LEADING_ARTISTS.flatMap((name) => {
    const match = people.find((artist) => normalizeName(artist.name) === name);
    return match === undefined ? [] : [match];
  });
  const leadingSet = new Set(leading);
  const byName = (left: CatalogueArtist, right: CatalogueArtist) =>
    compare(left.name, right.name);
  const rest = [
    ...people.filter((artist) => !leadingSet.has(artist)).sort(byName),
    ...artists.filter((artist) => artist.isOrganization).sort(byName),
  ];
  return { leading, rest };
}

interface ArtistHoldings {
  readonly artist: CatalogueArtist;
  /** The artist's holdings at this institution, in record order. */
  readonly holdings: readonly CataloguePublicHolding[];
}

interface InstitutionHolding {
  readonly name: string;
  /** A to Z. */
  readonly artists: readonly ArtistHoldings[];
}

/**
 * Public collections that also hold the artists' work, each with the
 * artists it holds and the holdings the records cite; the institutions
 * holding the most artists first, then A to Z.
 */
export function aggregateInstitutions(
  artists: readonly CatalogueArtist[],
  compare: Compare
): InstitutionHolding[] {
  const byKey = new Map<
    string,
    { name: string; artists: Map<CatalogueArtist, CataloguePublicHolding[]> }
  >();
  for (const artist of artists) {
    for (const holding of artist.publicCollections) {
      const name = holding.institution.trim();
      if (name === "") continue;
      const key = normalizeName(name);
      const entry = byKey.get(key) ?? {
        name,
        artists: new Map<CatalogueArtist, CataloguePublicHolding[]>(),
      };
      const held = entry.artists.get(artist) ?? [];
      held.push(holding);
      entry.artists.set(artist, held);
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()]
    .map((entry) => ({
      name: entry.name,
      artists: [...entry.artists.entries()]
        .map(([artist, holdings]) => ({ artist, holdings }))
        .sort((left, right) => compare(left.artist.name, right.artist.name)),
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

/** Where a work sits in the paths graphic: only works in the Collection reach it. */
export function workStage(work: CatalogueWork): "acquisition" | "collection" {
  return work.status === "inCollection" ? "collection" : "acquisition";
}

/**
 * True when a path has acquisitions and none of them has a status yet: its
 * works are selected (an open call's picks), not acquired.
 */
export function isSelectionOnly(
  acquisitions: readonly CatalogueAcquisition[]
): boolean {
  return (
    acquisitions.length > 0 &&
    acquisitions.every((acquisition) => acquisition.status === null)
  );
}

/** The last segment of a Museum address: an acquisition's slug. */
function lastSegment(href: string): string {
  const path = href.split(/[?#]/u)[0] ?? "";
  return (
    path
      .split("/")
      .filter((segment) => segment !== "")
      .at(-1) ?? ""
  );
}

/** The Collection filtered by one facet, from the item's Museum address. */
function collectionFilteredBy(key: "acquisition" | "artist", href: string) {
  return `${museumRoutes.collection}?${key}=${encodeURIComponent(
    lastSegment(href)
  )}`;
}

/** The Collection showing one acquisition's works. */
function collectionForAcquisition(href: string): string {
  return collectionFilteredBy("acquisition", href);
}

/** The one link every work shares, if there is one. */
function sharedLink<T>(
  works: readonly CatalogueWork[],
  candidates: readonly T[],
  covers: (candidate: T, work: CatalogueWork) => boolean
): T | null {
  return (
    candidates.find((candidate) =>
      works.every((work) => covers(candidate, work))
    ) ?? null
  );
}

/**
 * Where "+N more works" leads, for the `works` it stands for: the Collection
 * filtered to one acquisition, or else to one artist, when the works are all
 * in the Collection and that one filter shows them all; otherwise the page
 * of the path's largest acquisition (an open call's selection, not yet in
 * the Collection, is listed there), or the Acquisitions index.
 */
export function moreWorksHref(
  acquisitions: readonly CatalogueAcquisition[],
  works: readonly CatalogueWork[]
): string {
  if (
    works.length > 0 &&
    works.every((work) => workStage(work) === "collection")
  ) {
    const acquisition = sharedLink(works, acquisitions, (candidate, work) =>
      candidate.works.some((item) => item.id === work.id)
    );
    if (acquisition !== null) return collectionForAcquisition(acquisition.href);
    const artist = sharedLink(
      works,
      works[0]?.artists ?? [],
      (candidate, work) =>
        work.artists.some((item) => item.href === candidate.href)
    );
    if (artist !== null) return collectionFilteredBy("artist", artist.href);
  }
  const largest = [...acquisitions].sort(
    (left, right) => right.works.length - left.works.length
  )[0];
  return largest === undefined ? museumRoutes.acquisitions : largest.href;
}

interface VotedCounts {
  /** Acquisitions an adopted decision of the 6529 Network names by itself. */
  readonly voted: number;
  /** Acquisitions whose only Network decisions approved them in advance. */
  readonly advance: number;
}

/**
 * How many of the acquisitions rest on an adopted vote of the 6529 Network:
 * one the Network voted on, or one it approved in advance (a decision that
 * names it only as its authority). An open or rejected vote does not count,
 * and the others rest on no adopted vote of the Network.
 */
export function votedAcquisitionCounts(
  acquisitions: readonly CatalogueAcquisition[],
  decisions: ReadonlyMap<string, CatalogueDecision>
): VotedCounts {
  let voted = 0;
  let advance = 0;
  for (const acquisition of acquisitions) {
    const network = acquisition.decisions.filter((link) => {
      const decision = decisions.get(link.href);
      return (
        decision?.decidedBy === "network" && decision.outcome === "adopted"
      );
    });
    if (network.length === 0) continue;
    const onItself = network.some(
      (link) => !acquisition.authorityDecisions.includes(link.href)
    );
    if (onItself) voted += 1;
    else advance += 1;
  }
  return { voted, advance };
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
  | "essays";

/** People (not organizations) with at least one work in the Collection. */
export function collectionArtistCount(
  artists: readonly CatalogueArtist[]
): number {
  return artists.filter(
    (artist) =>
      !artist.isOrganization &&
      artist.works.some((work) => work.status === "inCollection")
  ).length;
}

/**
 * Acquisitions with a status (in the Collection or coming); an open call's
 * selection, with no status yet, is not counted.
 */
export function acquiredCount(
  acquisitions: readonly CatalogueAcquisition[]
): number {
  return acquisitions.filter(
    (acquisition) =>
      acquisition.status === "inCollection" || acquisition.status === "coming"
  ).length;
}

/**
 * The figures the home page shows, each counting what the page it names
 * shows, in order and only those above zero.
 */
export function homeCounts(
  catalogue: Pick<Catalogue, "counts" | "artists" | "acquisitions" | "essays">
): { readonly key: HomeCountKey; readonly value: number }[] {
  const values: readonly (readonly [HomeCountKey, number])[] = [
    ["worksInCollection", catalogue.counts.worksInCollection],
    ["worksComing", catalogue.counts.worksComing],
    ["artists", collectionArtistCount(catalogue.artists)],
    ["acquisitions", acquiredCount(catalogue.acquisitions)],
    ["decisions", catalogue.counts.decisions],
    ["essays", catalogue.essays.length],
  ];
  return values.flatMap(([key, value]) => (value > 0 ? [{ key, value }] : []));
}

/** Decisions by their address, to read a linked decision's facts. */
export function decisionsByHref(
  decisions: readonly CatalogueDecision[]
): ReadonlyMap<string, CatalogueDecision> {
  return new Map(decisions.map((decision) => [decision.href, decision]));
}
