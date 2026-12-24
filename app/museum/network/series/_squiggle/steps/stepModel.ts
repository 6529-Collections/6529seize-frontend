import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { formatInteger, formatNumber } from "@/i18n/format";

import {
  controlPoints,
  curvePoint,
  discCount,
  discHue,
  hashBytes,
  type SquiggleParams,
  type SquiggleType,
} from "@/lib/museum/squiggle/script";
import { SQUIGGLE_COUNT } from "@/lib/museum/squiggle/tokenSet";

/*
 * What the script explorer says and draws for one hash, worked out from
 * the values the script derives from it. Pure, so tests can check every
 * number the room shows.
 */

/** #6529's hash, for when the token set cannot be read. */
export const MUSEUM_HASH_FALLBACK =
  "0xa26445775f4debf15cab60ab2ef32ddb926e21464e72e8360555e801a24bcaf3";

export const STEP_IDS = [
  "hash",
  "parameters",
  "points",
  "curve",
  "discs",
  "colour",
  "type",
  "finished",
] as const;

export type StepId = (typeof STEP_IDS)[number];

/** The parts of the drawing a visitor can switch on and off. */
export const LAYER_IDS = [
  "points",
  "curve",
  "discs",
  "colour",
  "ribs",
] as const;

export type LayerId = (typeof LAYER_IDS)[number];

export type Layers = Readonly<Record<LayerId, boolean>>;

const ALL_ON: Layers = {
  points: false,
  curve: false,
  discs: true,
  colour: true,
  ribs: true,
};

/** What each step shows when the visitor arrives at it. */
export const STEP_LAYERS: Readonly<Record<StepId, Layers>> = {
  hash: ALL_ON,
  parameters: ALL_ON,
  points: {
    points: true,
    curve: false,
    discs: false,
    colour: false,
    ribs: false,
  },
  curve: {
    points: true,
    curve: true,
    discs: false,
    colour: false,
    ribs: false,
  },
  discs: {
    points: false,
    curve: false,
    discs: true,
    colour: false,
    ribs: false,
  },
  colour: {
    points: false,
    curve: false,
    discs: true,
    colour: true,
    ribs: false,
  },
  type: ALL_ON,
  finished: ALL_ON,
};

/** What one byte of the hash sets. */
type ByteRole =
  | "heights"
  | "unread"
  | "pipe"
  | "bold"
  | "ribs"
  | "ribGrey"
  | "segments"
  | "ht"
  | "spread"
  | "startHue"
  | "direction"
  | "slinky";

/** The colour a role is drawn in: roles that work together share one. */
export type RoleFamily = "heights" | "type" | "shape" | "colour" | "unread";

const RULE_ROLES: Readonly<Record<number, ByteRole>> = {
  22: "pipe",
  23: "bold",
  24: "ribs",
  25: "ribGrey",
  26: "segments",
  27: "ht",
  28: "spread",
  29: "startHue",
  30: "direction",
  31: "slinky",
};

export const ROLE_FAMILY: Readonly<Record<ByteRole, RoleFamily>> = {
  heights: "heights",
  unread: "unread",
  pipe: "type",
  bold: "type",
  ribs: "type",
  ribGrey: "type",
  slinky: "type",
  segments: "shape",
  ht: "shape",
  spread: "colour",
  startHue: "colour",
  direction: "colour",
};

/** The last byte that sets a control point's height: spans + 2. */
export function lastHeightByte(params: SquiggleParams): number {
  return params.spans + 2;
}

/** What byte `index` (0 to 31) sets for this hash. */
export function byteRole(params: SquiggleParams, index: number): ByteRole {
  const rule = RULE_ROLES[index];
  if (rule !== undefined) return rule;
  return index <= lastHeightByte(params) ? "heights" : "unread";
}

interface KeyEntry {
  readonly family: RoleFamily;
  readonly from: number;
  readonly to: number;
}

/** The key to the byte grid's colours, for this hash. */
export function byteKey(params: SquiggleParams): readonly KeyEntry[] {
  const last = lastHeightByte(params);
  return [
    { family: "heights", from: 0, to: last },
    { family: "unread", from: last + 1, to: 21 },
    { family: "type", from: 22, to: 25 },
    { family: "shape", from: 26, to: 27 },
    { family: "colour", from: 28, to: 30 },
    { family: "type", from: 31, to: 31 },
  ];
}

function range(from: number, to: number): number[] {
  const values: number[] = [];
  for (let value = from; value <= to; value++) values.push(value);
  return values;
}

/** The bytes each step reads, lit in the grid. */
export function stepBytes(step: StepId, params: SquiggleParams): number[] {
  const heights = range(0, lastHeightByte(params));
  switch (step) {
    case "hash":
    case "finished":
      return range(0, 31);
    case "parameters":
      return range(22, 31);
    case "points":
      return [...heights, 26, 27];
    case "curve":
      return heights;
    case "discs":
      return [22, 23, 31];
    case "colour":
      return [28, 29, 30];
    case "type":
      return [22, 23, 24, 25, 31];
  }
}

/** A line range of the script, first and last line, both included. */
export type LineRange = readonly [number, number];

/**
 * The lines of the script that do each step, by their numbers in the script
 * as the Art Blocks contract stores it (167 lines).
 */
export function stepLines(
  step: StepId,
  params: SquiggleParams
): readonly LineRange[] {
  switch (step) {
    case "hash":
      return [[1, 10]];
    case "parameters":
      return [
        [24, 30],
        [39, 41],
        [48, 49],
      ];
    case "points":
      return [
        [39, 40],
        [50, 51],
      ];
    case "curve":
      return [[52, 55]];
    case "discs":
      return [[49, 49], [52, 52], discLines(params)];
    case "colour":
      return [
        [24, 25],
        [41, 41],
        [56, 56],
        [99, 99],
      ];
    case "type":
      return typeLines(params.type);
    case "finished":
      return [
        [45, 47],
        [105, 135],
        [138, 154],
      ];
  }
}

function discLines(params: SquiggleParams): LineRange {
  switch (discKind(params)) {
    case "fuzzy":
      return [58, 65];
    case "pipe":
      return [67, 89];
    case "ring":
      return [77, 89];
    case "disc":
    case "bold":
      return [84, 89];
  }
}

function typeLines(type: SquiggleType): readonly LineRange[] {
  switch (type) {
    case "Ribbed":
      return [
        [29, 29],
        [48, 48],
        [91, 97],
      ];
    case "Bold":
      return [
        [28, 28],
        [89, 89],
      ];
    case "Slinky":
      return [
        [26, 26],
        [77, 83],
      ];
    case "Pipe":
      return [
        [26, 27],
        [67, 75],
      ];
    case "Fuzzy":
      return [
        [12, 12],
        [27, 27],
        [30, 30],
        [58, 65],
        [101, 101],
        [156, 166],
      ];
    case "Normal":
      return [[26, 30]];
  }
}

/** The lines that read one byte. */
export function byteLines(role: ByteRole): readonly LineRange[] {
  switch (role) {
    case "heights":
      return [[55, 55]];
    case "unread":
      return [];
    case "pipe":
      return [[27, 27]];
    case "bold":
      return [[28, 28]];
    case "ribs":
      return [
        [29, 29],
        [48, 48],
      ];
    case "ribGrey":
      return [[94, 94]];
    case "segments":
      return [[39, 39]];
    case "ht":
      return [[40, 40]];
    case "spread":
      return [[41, 41]];
    case "startHue":
      return [[24, 24]];
    case "direction":
      return [[25, 25]];
    case "slinky":
      return [[26, 26]];
  }
}

/** Whether `line` falls in any of `ranges`. */
export function inRanges(line: number, ranges: readonly LineRange[]): boolean {
  return ranges.some(([from, to]) => line >= from && line <= to);
}

/** Whether the script draws grey ribs on this line (the Ribbed type). */
function ribsDrawn(params: SquiggleParams): boolean {
  return params.type === "Ribbed";
}

/** Whether position `i` of a span gets a rib, as line 92 decides. */
function ribAt(params: SquiggleParams, i: number): boolean {
  return i % params.div === 0 || i === 0 || i === params.steps - 1;
}

/** How many grey ribs the script draws on this line. */
export function ribCount(params: SquiggleParams): number {
  if (!ribsDrawn(params)) return 0;
  let perSpan = 0;
  for (let i = 0; i <= params.steps; i++) if (ribAt(params, i)) perSpan++;
  return perSpan * params.spans;
}

/** How the discs are drawn, for the words of the discs step. */
type DiscKind = "disc" | "bold" | "ring" | "pipe" | "fuzzy";

export function discKind(params: SquiggleParams): DiscKind {
  if (params.fuzzy) return "fuzzy";
  if (params.slinky && params.pipe) return "pipe";
  if (params.slinky) return "ring";
  if (params.bold) return "bold";
  return "disc";
}

/** The positions the script steps through: spans × (steps + 1). */
export function positionCount(params: SquiggleParams): number {
  return discCount(params);
}

/** The hue of the first disc and of the last. */
export function hueRun(params: SquiggleParams): {
  readonly first: number;
  readonly last: number;
} {
  return {
    first: discHue(params, 0),
    last: discHue(params, discCount(params) - 1),
  };
}

/** A number with at most `digits` decimals, trailing zeros dropped. */
export function decimal(
  value: number,
  digits: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatNumber(locale, value, { maximumFractionDigits: digits });
}

export function whole(
  value: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatInteger(locale, value);
}

/** The highest token number, 9,999. */
export const LAST_TOKEN = SQUIGGLE_COUNT - 1;

/**
 * A token number typed by a visitor or read from the address: digits,
 * optionally after "#", from 0 to 9,999. Null for anything else.
 */
export function parseTokenNumber(input: string): number | null {
  const match = /^#?\s*(\d{1,5})$/u.exec(input.trim());
  if (match === null) return null;
  const value = Number(match[1]);
  return value <= LAST_TOKEN ? value : null;
}

/** Changed bytes, by byte number. */
export type Edits = Readonly<Record<number, number>>;

/** `hash` with `edits` applied. */
export function applyEdits(hash: string, edits: Edits): string {
  const bytes = hashBytes(hash);
  for (const [index, value] of Object.entries(edits)) {
    bytes[Number(index)] = value;
  }
  return `0x${bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * `edits` with byte `index` set to `value` against the token's own
 * `bytes`; a byte set back to its own value drops out.
 */
export function withEdit(
  edits: Edits,
  bytes: readonly number[],
  index: number,
  value: number
): Edits {
  const clamped = Math.min(255, Math.max(0, Math.round(value)));
  const next: Record<number, number> = { ...edits };
  if (bytes[index] === clamped) delete next[index];
  else next[index] = clamped;
  return next;
}

/** The byte numbers changed, in order. */
export function editedBytes(edits: Edits): number[] {
  return Object.keys(edits)
    .map(Number)
    .sort((a, b) => a - b);
}

/** The bytes that decide the type, and the side of its limit each needs. */
const TYPE_RULES: Readonly<
  Record<SquiggleType, Readonly<Record<number, boolean>>>
> = {
  Fuzzy: { 22: true, 31: false },
  Pipe: { 22: true, 31: true },
  Slinky: { 22: false, 31: true },
  Bold: { 22: false, 31: false, 23: true },
  Ribbed: { 22: false, 31: false, 23: false, 24: true },
  Normal: { 22: false, 31: false, 23: false, 24: false },
};

/** Each type byte's limit (below it, the rule applies) and a value under it. */
const TYPE_LIMITS: Readonly<
  Record<number, { readonly limit: number; readonly below: number }>
> = {
  22: { limit: 32, below: 16 },
  23: { limit: 15, below: 7 },
  24: { limit: 30, below: 15 },
  31: { limit: 35, below: 17 },
};

/**
 * The byte values that give `type`: only the type bytes on the wrong side
 * of their limit change, to a value below the limit or to 128.
 */
export function typeChanges(
  bytes: readonly number[],
  type: SquiggleType
): Record<number, number> {
  const changes: Record<number, number> = {};
  for (const [key, below] of Object.entries(TYPE_RULES[type])) {
    const index = Number(key);
    const { limit, below: under } = TYPE_LIMITS[index]!;
    const value = bytes[index]!;
    if (below && value >= limit) changes[index] = under;
    if (!below && value < limit) changes[index] = 128;
  }
  return changes;
}

/** Byte 30 moved across 128, which turns the colour round. */
export function reversedDirection(value: number): number {
  return value < 128 ? value + 128 : value - 128;
}

/** The token whose hash is `hash` in an index's joined hashes, or null. */
export function tokenWithHash(hashes: string, hash: string): number | null {
  const hex = hash.slice(2).toLowerCase();
  let at = hashes.indexOf(hex);
  while (at !== -1 && at % 64 !== 0) at = hashes.indexOf(hex, at + 1);
  return at === -1 ? null : at / 64;
}

/** The script's speed after Up (line 106 on): 0.1, or 1 with Shift. */
export function speedUp(speed: number, wholeStep: boolean): number {
  if (speed >= 20) return 20;
  return wholeStep ? speed + 1 : speed + 0.1;
}

/** The script's speed after Down: never below 0.1. */
export function speedDown(speed: number, wholeStep: boolean): number {
  if (wholeStep) return speed > 1 ? speed - 1 : 0.1;
  return speed > 0.1 ? speed - 0.1 : 0.1;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * The curve: for each span, `perSpan` + 1 points of p5's curvePoint over
 * four neighbouring control points, as the script steps t. Coordinates as
 * `controlPoints` gives them.
 */
export function curveSamples(
  params: SquiggleParams,
  width: number,
  perSpan: number
): Point[] {
  const points = controlPoints(params, width);
  const samples: Point[] = [];
  for (let j = 0; j < params.spans; j++) {
    const [a, b, c, d] = [
      points[j]!,
      points[j + 1]!,
      points[j + 2]!,
      points[j + 3]!,
    ];
    for (let s = j === 0 ? 0 : 1; s <= perSpan; s++) {
      const t = s / perSpan;
      samples.push({
        x: curvePoint(a.x, b.x, c.x, d.x, t),
        y: curvePoint(a.y, b.y, c.y, d.y, t),
      });
    }
  }
  return samples;
}

interface LabelPlacement {
  /** Centre of the label. */
  readonly x: number;
  /** Top of the label. */
  readonly top: number;
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

function overlaps(a: Box, b: Box): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

/**
 * Places a label above or below each dot so no two labels touch each other
 * or another dot, and all stay inside `bounds`. A dot higher than its
 * neighbours takes its label above, a lower one below; the other side is
 * tried when the first is taken. Returns null when any label cannot be
 * placed, so a drawing shows all its labels or none.
 */
export function placeLabels(
  points: readonly Point[],
  widths: readonly number[],
  options: {
    readonly height: number;
    readonly radius: number;
    readonly gap: number;
    readonly padding: number;
    readonly bounds: Box;
  }
): LabelPlacement[] | null {
  const { height, radius, gap, padding, bounds } = options;
  const dots: Box[] = points.map((point) => ({
    left: point.x - radius,
    top: point.y - radius,
    right: point.x + radius,
    bottom: point.y + radius,
  }));
  const placed: Box[] = [];
  const result: LabelPlacement[] = [];
  for (const [index, point] of points.entries()) {
    const neighbours = [points[index - 1], points[index + 1]].filter(
      (other): other is Point => other !== undefined
    );
    const around =
      neighbours.reduce((sum, other) => sum + other.y, 0) /
      Math.max(1, neighbours.length);
    const preferAbove = point.y <= around;
    const half = (widths[index] ?? 0) / 2;
    const box = (above: boolean): Box => {
      const top = above
        ? point.y - radius - gap - height
        : point.y + radius + gap;
      return {
        left: point.x - half - padding,
        top: top - padding,
        right: point.x + half + padding,
        bottom: top + height + padding,
      };
    };
    const fits = (candidate: Box) =>
      candidate.left >= bounds.left &&
      candidate.right <= bounds.right &&
      candidate.top >= bounds.top &&
      candidate.bottom <= bounds.bottom &&
      !placed.some((other) => overlaps(candidate, other)) &&
      !dots.some((dot) => overlaps(candidate, dot));
    const choice = [preferAbove, !preferAbove]
      .map((above) => box(above))
      .find(fits);
    if (choice === undefined) return null;
    placed.push(choice);
    result.push({ x: point.x, top: choice.top + padding });
  }
  return result;
}
