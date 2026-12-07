import {
  DAY_ZERO_END,
  DAY_ZERO_START,
  type SquiggleFacts,
} from "@/lib/museum/squiggle/facts";
import {
  discHue,
  SQUIGGLE_TYPES,
  type SquiggleType,
} from "@/lib/museum/squiggle/script";
import type {
  SquiggleToken,
  SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";
import {
  SQUIGGLE_SPECTRUMS,
  type ColorDirection,
  type SquiggleSpectrum,
} from "@/lib/museum/squiggle/traits";

/*
 * Every number the "Mints and traits" room shows, computed from the token set
 * and the per-token facts: mints by day and month, the official traits'
 * counts, the first disc's hue, and the public mint's prices and minters.
 */

const DAY = 86_400;

/** The values the script can give, so a value no Squiggle has still shows. */
const SEGMENT_VALUES: readonly number[] = [12, 13, 14, 15, 16, 17, 18, 19, 20];
const HEIGHT_VALUES: readonly number[] = [3, 4];
const DIRECTIONS: readonly ColorDirection[] = ["Forward", "Reverse"];
const STEP_VALUES: readonly number[] = [50, 200, 1000];

/**
 * The first disc's hue is a whole number from 0 to 255. Bands of eight hues
 * split those 256 values evenly, so no band is taller for holding more hues.
 */
export const HUE_BAND_WIDTH = 8;
export const HUE_BANDS = 256 / HUE_BAND_WIDTH;

/** How many Squiggles have one value of a trait. */
export interface Tally<Key> {
  readonly key: Key;
  readonly count: number;
}

/** Mints in one UTC day; `start` is 00:00 UTC, in seconds. */
export interface DayTally {
  readonly start: number;
  readonly count: number;
}

/** Mints in one UTC month; `start` is the 1st at 00:00 UTC, in seconds. */
export interface MonthTally {
  readonly start: number;
  readonly count: number;
}

/** A phase's mints: how many, and the first and last mint times. */
export interface MintSpan {
  readonly count: number;
  readonly first: number | null;
  readonly last: number | null;
}

export interface TypeTally extends Tally<SquiggleType> {
  /** The lowest-numbered token of the type, and its hash. */
  readonly example: { readonly tokenId: number; readonly hash: string } | null;
}

export interface HueBand {
  readonly index: number;
  /** The band's first and last hue, inclusive. */
  readonly from: number;
  readonly to: number;
  readonly count: number;
}

export interface PriceTally {
  /** What each mint paid, in wei, without leading zeros. */
  readonly wei: string;
  readonly count: number;
}

export interface SquiggleNumbers {
  readonly total: number;
  readonly publicMint: MintSpan;
  readonly reserved: MintSpan;
  /** Mints on 27 November 2020, UTC. */
  readonly dayZero: number;
  /** The pause transaction's block time. */
  readonly pause: number;
  /** Public mints by UTC day, from the first public mint's day to the pause's day. */
  readonly days: readonly DayTally[];
  /** Mints after the pause by UTC month, from the first such month to the last. */
  readonly months: readonly MonthTally[];
  /** Largest first; ties in the script's order. */
  readonly types: readonly TypeTally[];
  /** In Art Blocks' order: Normal, HyperRainbow, Full, Perfect. */
  readonly spectrums: readonly Tally<SquiggleSpectrum>[];
  readonly segments: readonly Tally<number>[];
  readonly heights: readonly Tally<number>[];
  readonly directions: readonly Tally<ColorDirection>[];
  readonly steps: readonly Tally<number>[];
  readonly hues: readonly HueBand[];
  /** Lowest price first. */
  readonly publicPrices: readonly PriceTally[];
  readonly reservedPrices: readonly PriceTally[];
  /**
   * Whether every reserved mint that carried a payment was sent by the
   * address that paused the project, the artist's address.
   */
  readonly reservedPaidByArtist: boolean;
  /** Distinct transaction senders and Mint recipients in the public mint. */
  readonly publicSenders: number;
  readonly publicRecipients: number;
}

/** 00:00 UTC of the day holding `unix`. */
export function utcDayStart(unix: number): number {
  return Math.floor(unix / DAY) * DAY;
}

/** 00:00 UTC on the 1st of the month holding `unix`. */
export function utcMonthStart(unix: number): number {
  const date = new Date(unix * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000;
}

function nextUtcMonth(start: number): number {
  const date = new Date(start * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / 1000;
}

function span(tokens: readonly SquiggleToken[]): MintSpan {
  let first: number | null = null;
  let last: number | null = null;
  for (const { mint } of tokens) {
    if (first === null || mint.unix < first) first = mint.unix;
    if (last === null || mint.unix > last) last = mint.unix;
  }
  return { count: tokens.length, first, last };
}

/** Counts by key: every key in `seed` (zero if none), then any other found. */
function tally<Key>(
  values: readonly Key[],
  seed: readonly Key[],
  compare: (left: Key, right: Key) => number
): Tally<Key>[] {
  const counts = new Map<Key, number>(seed.map((key) => [key, 0]));
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const extra = [...counts.keys()]
    .filter((key) => !seed.includes(key))
    .sort(compare);
  return [...seed, ...extra].map((key) => ({
    key,
    count: counts.get(key) ?? 0,
  }));
}

const byNumber = (left: number, right: number) => left - right;
function byText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** -1, 0 or 1, as a sort comparator answers. */
function signOf(value: bigint): number {
  if (value < 0n) return -1;
  if (value > 0n) return 1;
  return 0;
}

function dayTallies(
  tokens: readonly SquiggleToken[],
  until: number
): DayTally[] {
  if (tokens.length === 0) return [];
  const counts = new Map<number, number>();
  let first = Number.POSITIVE_INFINITY;
  let last = utcDayStart(until);
  for (const { mint } of tokens) {
    const day = utcDayStart(mint.unix);
    counts.set(day, (counts.get(day) ?? 0) + 1);
    first = Math.min(first, day);
    last = Math.max(last, day);
  }
  const days: DayTally[] = [];
  for (let day = first; day <= last; day += DAY) {
    days.push({ start: day, count: counts.get(day) ?? 0 });
  }
  return days;
}

function monthTallies(tokens: readonly SquiggleToken[]): MonthTally[] {
  if (tokens.length === 0) return [];
  const counts = new Map<number, number>();
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const { mint } of tokens) {
    const month = utcMonthStart(mint.unix);
    counts.set(month, (counts.get(month) ?? 0) + 1);
    first = Math.min(first, month);
    last = Math.max(last, month);
  }
  const months: MonthTally[] = [];
  for (let month = first; month <= last; month = nextUtcMonth(month)) {
    months.push({ start: month, count: counts.get(month) ?? 0 });
  }
  return months;
}

/** The band of a first-disc hue, 0 to 255. */
export function hueBandOf(hue: number): number {
  return Math.min(HUE_BANDS - 1, Math.max(0, Math.floor(hue / HUE_BAND_WIDTH)));
}

function priceTallies(tokens: readonly SquiggleToken[]): PriceTally[] {
  const counts = new Map<string, number>();
  for (const { mint } of tokens) {
    const wei = BigInt(mint.valueWei).toString();
    counts.set(wei, (counts.get(wei) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([left], [right]) => signOf(BigInt(left) - BigInt(right)))
    .map(([wei, count]) => ({ wei, count }));
}

export function squiggleNumbers(
  set: SquiggleTokenSet,
  facts: readonly SquiggleFacts[]
): SquiggleNumbers {
  const publicTokens = set.tokens.filter((token) => token.phase === "public");
  const reservedTokens = set.tokens.filter(
    (token) => token.phase === "reserved"
  );

  const examples = new Map<SquiggleType, TypeTally["example"]>();
  for (const { token, traits } of facts) {
    const known = examples.get(traits.type);
    if (
      known === undefined ||
      (known !== null && token.tokenId < known.tokenId)
    ) {
      examples.set(traits.type, { tokenId: token.tokenId, hash: token.hash });
    }
  }
  const types = tally(
    facts.map((fact) => fact.traits.type),
    SQUIGGLE_TYPES,
    byText
  )
    .map((entry, order) => ({ entry, order }))
    .sort(
      (left, right) =>
        right.entry.count - left.entry.count || left.order - right.order
    )
    .map(
      ({ entry }): TypeTally => ({
        ...entry,
        example: examples.get(entry.key) ?? null,
      })
    );

  const hueCounts = new Array<number>(HUE_BANDS).fill(0);
  for (const fact of facts) {
    const band = hueBandOf(discHue(fact.params, 0));
    hueCounts[band] = (hueCounts[band] ?? 0) + 1;
  }

  return {
    total: set.tokens.length,
    publicMint: span(publicTokens),
    reserved: span(reservedTokens),
    dayZero: set.tokens.filter(
      ({ mint }) => mint.unix >= DAY_ZERO_START && mint.unix < DAY_ZERO_END
    ).length,
    pause: set.pause.unix,
    days: dayTallies(publicTokens, set.pause.unix),
    months: monthTallies(reservedTokens),
    types,
    spectrums: tally(
      facts.map((fact) => fact.traits.spectrum),
      SQUIGGLE_SPECTRUMS,
      byText
    ),
    segments: tally(
      facts.map((fact) => fact.traits.segments),
      SEGMENT_VALUES,
      byNumber
    ),
    heights: tally(
      facts.map((fact) => fact.traits.height),
      HEIGHT_VALUES,
      byNumber
    ),
    directions: tally(
      facts.map((fact) => fact.traits.colorDirection),
      DIRECTIONS,
      byText
    ),
    steps: tally(
      facts.map((fact) => fact.traits.stepsBetween),
      STEP_VALUES,
      byNumber
    ),
    hues: hueCounts.map((count, index) => ({
      index,
      from: index * HUE_BAND_WIDTH,
      to: index * HUE_BAND_WIDTH + HUE_BAND_WIDTH - 1,
      count,
    })),
    publicPrices: priceTallies(publicTokens),
    reservedPrices: priceTallies(reservedTokens),
    reservedPaidByArtist:
      set.pause.sender !== null &&
      reservedTokens
        .filter((token) => token.mint.valueWei !== "0")
        .every((token) => token.mint.sender === set.pause.sender),
    publicSenders: new Set(publicTokens.map(({ mint }) => mint.sender)).size,
    publicRecipients: new Set(publicTokens.map(({ mint }) => mint.recipient))
      .size,
  };
}

/** The count of the tally with `key`, or 0. */
export function countOf<Key>(tallies: readonly Tally<Key>[], key: Key): number {
  return tallies.find((entry) => entry.key === key)?.count ?? 0;
}

/** The tally with the most Squiggles; the first of equals. Null when empty. */
export function busiest<Entry extends { readonly count: number }>(
  entries: readonly Entry[]
): Entry | null {
  let best: Entry | null = null;
  for (const entry of entries) {
    if (best === null || entry.count > best.count) best = entry;
  }
  return best;
}

/** The smallest of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × 10ⁿ at or above `value`. */
export function niceCeiling(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (step * power >= value - 1e-9) return step * power;
  }
  return 10 * power;
}

/**
 * An axis from 0 that reaches `max`, with at most `count` steps of 1, 2,
 * 2.5 or 5 × 10ⁿ. Returns the top and every tick, 0 first.
 */
export function niceTicks(
  max: number,
  count: number
): { readonly top: number; readonly ticks: readonly number[] } {
  if (!Number.isFinite(max) || max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  let step = 10 * power;
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    if (multiple * power >= raw - 1e-9) {
      step = multiple * power;
      break;
    }
  }
  const top = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let tick = 0; tick <= top + 1e-9; tick += step) {
    ticks.push(Math.round(tick * 1e6) / 1e6);
  }
  return { top, ticks };
}

/**
 * A scale for labelled bars. When the largest value is more than `ratio`
 * times the next, its bar is cut and the others are drawn to a scale that
 * fits the next largest, so small counts stay visible.
 */
export function barScale(
  values: readonly number[],
  ratio = 4
): { readonly max: number; readonly cut: number | null } {
  const sorted = [...values].sort((left, right) => right - left);
  const first = sorted[0] ?? 0;
  const second = sorted[1] ?? 0;
  if (second > 0 && first > ratio * second) {
    return { max: niceCeiling(second * 1.1), cut: values.indexOf(first) };
  }
  return { max: Math.max(first, 1), cut: null };
}

/** The words for 0 to 100, in the room's strings. */
export interface NumberWords {
  /** zero to nineteen */
  readonly units: readonly string[];
  /** twenty to ninety */
  readonly tens: readonly string[];
  readonly hundred: string;
}

/** A whole number from 0 to 100 in words ("forty-three"); null otherwise. */
export function spelledNumber(
  value: number,
  words: NumberWords
): string | null {
  if (!Number.isInteger(value) || value < 0 || value > 100) return null;
  if (value === 100) return words.hundred;
  if (value < 20) return words.units[value] ?? null;
  const ten = words.tens[Math.floor(value / 10) - 2];
  if (ten === undefined) return null;
  const unit = value % 10;
  if (unit === 0) return ten;
  const unitWord = words.units[unit];
  return unitWord === undefined ? null : `${ten}-${unitWord}`;
}

/** A column's box: its left edge and width, its top and its baseline. */
interface ColumnBox {
  readonly x: number;
  readonly width: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The path of a column from `bottom` up to `top`, its top corners rounded
 * by `rx` across and `ry` down, square at the baseline.
 */
export function columnPath(box: ColumnBox, rx: number, ry: number): string {
  const { x, width, top, bottom } = box;
  const round = (value: number) => Number(value.toFixed(3));
  const across = Math.min(rx, width / 2);
  const down = Math.min(ry, bottom - top);
  const left = round(x);
  const right = round(x + width);
  return [
    `M${left} ${round(bottom)}`,
    `V${round(top + down)}`,
    `Q${left} ${round(top)} ${round(x + across)} ${round(top)}`,
    `H${round(x + width - across)}`,
    `Q${right} ${round(top)} ${right} ${round(top + down)}`,
    `V${round(bottom)}Z`,
  ].join("");
}
