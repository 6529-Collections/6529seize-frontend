/**
 * Device names and platforms come from the server's device directory,
 * unsigned. These helpers keep one harmless inside a sentence (D258).
 */

/** Device names stay within the 48 visible characters the server stores. */
export const MAX_DEVICE_LABEL_LENGTH = 48;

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
 * Characters that render as nothing and could blank a name or hide text in
 * it: soft hyphen, Hangul fillers, Mongolian vowel separator, zero-width
 * space, word joiner, invisible operators and byte order mark. Tag
 * characters (U+E0000 to U+E007F) too. The zero-width joiners that emoji
 * sequences use are kept.
 */
const INVISIBLE_CODE_POINTS: ReadonlySet<number> = new Set([
  0x00ad, 0x115f, 0x1160, 0x180e, 0x200b, 0x2060, 0x2061, 0x2062, 0x2063,
  0x2064, 0x3164, 0xfeff, 0xffa0,
]);

const isInvisible = (codePoint: number): boolean =>
  INVISIBLE_CODE_POINTS.has(codePoint) ||
  (codePoint >= 0xe0000 && codePoint <= 0xe007f);

/** The name without characters that render as nothing. */
export function dropInvisible(value: string): string {
  let out = "";
  for (const character of value) {
    if (!isInvisible(character.codePointAt(0) ?? 0)) {
      out += character;
    }
  }
  return out;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * The first `max` visible characters (grapheme clusters), so a cut never
 * splits an emoji, a flag, or a letter from its accent.
 */
export function cutVisible(value: string, max: number): string {
  const parts: string[] = [];
  for (const { segment } of graphemes.segment(value)) {
    if (parts.length === max) {
      break;
    }
    parts.push(segment);
  }
  return parts.join("");
}
