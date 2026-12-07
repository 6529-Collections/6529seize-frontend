/**
 * Device names and platforms come from the server's device directory,
 * unsigned. These helpers keep one harmless inside a sentence (D258).
 */

/** Device names stay within the 48 visible characters the server stores. */
export const MAX_DEVICE_LABEL_LENGTH = 48;

/**
 * However the visible characters are built, a name never takes more than
 * this many UTF-16 code units.
 */
const MAX_DEVICE_LABEL_UNITS = 160;

/**
 * Combining marks kept on one character: enough for accents, Indic vowel
 * signs and emoji keycaps, too few to stack marks over other lines.
 */
const MAX_MARKS_PER_CHARACTER = 3;

type DevicePlatform = "web" | "desktop" | "phone";

const DEVICE_PLATFORMS: ReadonlySet<string> = new Set([
  "web",
  "desktop",
  "phone",
]);

/** True only for the platforms a device record may name. */
export const isDevicePlatform = (value: unknown): value is DevicePlatform =>
  typeof value === "string" && DEVICE_PLATFORMS.has(value);

/**
 * Format characters (soft hyphen, zero-width space, word joiner, byte order
 * mark, direction marks, tag characters and the like), private-use
 * characters and lone surrogates render as nothing or as a box.
 */
const INVISIBLE_CATEGORY = /[\p{Cf}\p{Co}\p{Cs}]/u;

/** The zero-width joiners that emoji sequences and some scripts use. */
const KEPT_JOINERS: ReadonlySet<number> = new Set([0x200c, 0x200d]);

/**
 * Other characters that render as nothing: the combining grapheme joiner,
 * Hangul fillers, Mongolian variation selectors, the Braille blank and the
 * ideographic variation selectors.
 */
const INVISIBLE_RANGES: readonly (readonly [number, number])[] = [
  [0x034f, 0x034f],
  [0x115f, 0x1160],
  [0x180b, 0x180f],
  [0x2800, 0x2800],
  [0x3164, 0x3164],
  [0xffa0, 0xffa0],
  [0xe0100, 0xe01ef],
];

function isInvisible(character: string): boolean {
  const codePoint = character.codePointAt(0) ?? 0;
  if (KEPT_JOINERS.has(codePoint)) {
    return false;
  }
  return (
    INVISIBLE_CATEGORY.test(character) ||
    INVISIBLE_RANGES.some(
      ([low, high]) => codePoint >= low && codePoint <= high
    )
  );
}

/** The name without characters that render as nothing. */
export function dropInvisible(value: string): string {
  let out = "";
  for (const character of value) {
    if (!isInvisible(character)) {
      out += character;
    }
  }
  return out;
}

const COMBINING_MARK = /\p{M}/u;

/**
 * The name with at most MAX_MARKS_PER_CHARACTER combining marks on each
 * character, so marks cannot pile up above or below the line. A kept
 * zero-width joiner does not start a new character for this count.
 */
export function limitMarks(value: string): string {
  let out = "";
  let marks = 0;
  for (const character of value) {
    if (COMBINING_MARK.test(character)) {
      marks += 1;
      if (marks > MAX_MARKS_PER_CHARACTER) {
        continue;
      }
    } else if (!KEPT_JOINERS.has(character.codePointAt(0) ?? 0)) {
      marks = 0;
    }
    out += character;
  }
  return out;
}

type GraphemeSegmenter = {
  segment(value: string): Iterable<{ segment: string }>;
};

let graphemeSegmenter: GraphemeSegmenter | null | undefined;

/**
 * Visible characters (grapheme clusters). Made on first use, and by code
 * point where the browser has no Intl.Segmenter (Firefox before 125).
 */
function visibleCharacters(value: string): string[] {
  if (graphemeSegmenter === undefined) {
    const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
    graphemeSegmenter = Segmenter
      ? new Segmenter(undefined, { granularity: "grapheme" })
      : null;
  }
  return graphemeSegmenter
    ? Array.from(graphemeSegmenter.segment(value), (part) => part.segment)
    : Array.from(value);
}

/**
 * The first `max` visible characters, never more than 160 UTF-16 units, so
 * a cut never splits an emoji, a flag, or a letter from its accent.
 */
export function cutVisible(value: string, max: number): string {
  let out = "";
  let count = 0;
  for (const character of visibleCharacters(value)) {
    if (
      count === max ||
      out.length + character.length > MAX_DEVICE_LABEL_UNITS
    ) {
      break;
    }
    out += character;
    count += 1;
  }
  return out;
}

/** A device name as the engine stores it: marks limited, then cut. */
export function boundDeviceLabel(value: string): string {
  return cutVisible(limitMarks(value), MAX_DEVICE_LABEL_LENGTH);
}
