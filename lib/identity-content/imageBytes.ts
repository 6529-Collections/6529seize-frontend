/**
 * The images 6529.io shows from a profile document: PNG, JPEG, WebP or
 * GIF, told by their first bytes (never by a file name or a declared type),
 * at most 1 MiB, one raw block. SVG and every other type are never shown.
 */
export const IMAGE_MAX_BYTES = 1_048_576;

export type ContentImageType =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "image/gif";

export const CONTENT_IMAGE_TYPES: readonly ContentImageType[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const startsWith = (bytes: Uint8Array, prefix: readonly number[], at = 0) =>
  bytes.length >= at + prefix.length &&
  prefix.every((byte, index) => bytes[at + index] === byte);

const ascii = (text: string): number[] =>
  Array.from(text, (character) => character.charCodeAt(0));

/** The image's type by its first bytes; null when it is none of the four. */
export function imageTypeOf(bytes: Uint8Array): ContentImageType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return "image/png";
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (
    startsWith(bytes, ascii("GIF87a")) ||
    startsWith(bytes, ascii("GIF89a"))
  ) {
    return "image/gif";
  }
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) {
    return "image/webp";
  }
  return null;
}
