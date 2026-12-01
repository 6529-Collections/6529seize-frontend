// Copied from 6529-Collections/6529-provenance-app src/imageSize.ts at commit daa6df1bf80006638b022cdfe632ce7f4b62680f.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0

/** The pixel size of an image, and the format its header names. */
export interface ImageSize {
  width: number;
  height: number;
  format: "image/png" | "image/gif" | "image/webp" | "image/jpeg";
}

function ascii(b: Uint8Array, at: number, text: string): boolean {
  if (b.length < at + text.length) return false;
  for (let i = 0; i < text.length; i++) if (b[at + i] !== text.charCodeAt(i)) return false;
  return true;
}

const u8 = (b: Uint8Array, i: number): number => b[i] ?? 0;
const u16le = (b: Uint8Array, i: number): number => u8(b, i) | (u8(b, i + 1) << 8);
const u16be = (b: Uint8Array, i: number): number => (u8(b, i) << 8) | u8(b, i + 1);
const u24le = (b: Uint8Array, i: number): number => u8(b, i) | (u8(b, i + 1) << 8) | (u8(b, i + 2) << 16);
const u32be = (b: Uint8Array, i: number): number =>
  ((u8(b, i) << 24) >>> 0) + (u16be(b, i + 1) << 8) + u8(b, i + 3);

function sized(width: number, height: number, format: ImageSize["format"]): ImageSize | undefined {
  return width > 0 && height > 0 ? { width, height, format } : undefined;
}

function png(b: Uint8Array): ImageSize | undefined {
  // The 8-byte signature, then the IHDR chunk: length, "IHDR", width and height, big-endian.
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || signature.some((v, i) => b[i] !== v) || !ascii(b, 12, "IHDR")) return undefined;
  return sized(u32be(b, 16), u32be(b, 20), "image/png");
}

function gif(b: Uint8Array): ImageSize | undefined {
  // "GIF87a" or "GIF89a", then the logical screen's width and height, little-endian.
  if (b.length < 10 || !(ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a"))) return undefined;
  return sized(u16le(b, 6), u16le(b, 8), "image/gif");
}

function webp(b: Uint8Array): ImageSize | undefined {
  // A RIFF container with form type "WEBP"; the first chunk's data starts at byte 20.
  if (b.length < 30 || !ascii(b, 0, "RIFF") || !ascii(b, 8, "WEBP")) return undefined;
  if (ascii(b, 12, "VP8 ")) {
    // Lossy: a 3-byte frame tag, the start code 9D 01 2A, then 14-bit width and height.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return undefined;
    return sized(u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff, "image/webp");
  }
  if (ascii(b, 12, "VP8L")) {
    // Lossless: the signature byte 0x2F, then width - 1 and height - 1 in 14 bits each.
    if (b[20] !== 0x2f) return undefined;
    const [b0, b1, b2, b3] = [u8(b, 21), u8(b, 22), u8(b, 23), u8(b, 24)];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return sized(width, height, "image/webp");
  }
  if (ascii(b, 12, "VP8X")) {
    // Extended: flags and 3 reserved bytes, then canvas width - 1 and height - 1 in 24 bits each.
    return sized(1 + u24le(b, 24), 1 + u24le(b, 27), "image/webp");
  }
  return undefined;
}

// The start-of-frame markers that carry the image's size; C4 (DHT), C8 (JPG) and CC (DAC) are not frames.
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function jpeg(b: Uint8Array): ImageSize | undefined {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return undefined;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return undefined;
    while (b[i] === 0xff && i < b.length) i++; // fill bytes before the marker
    const marker = u8(b, i);
    i++;
    if (marker === 0xd9 || marker === 0xda) return undefined; // end of image, or scan data before any frame
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue; // markers without a length
    const length = u16be(b, i);
    if (length < 2) return undefined;
    if (SOF.has(marker)) {
      // Length, sample precision, then height and width, big-endian.
      if (i + 7 > b.length) return undefined;
      return sized(u16be(b, i + 5), u16be(b, i + 3), "image/jpeg");
    }
    i += length;
  }
  return undefined;
}

/**
 * Reads the width and height of a PNG, GIF, WebP (lossy, lossless or extended) or JPEG image from its
 * header, without decoding it. Returns undefined for any other format or for a header too short or
 * malformed to read. The bytes are not otherwise checked: run it on bytes that already matched
 * their content hash.
 */
export function imageSize(bytes: Uint8Array): ImageSize | undefined {
  return png(bytes) ?? webp(bytes) ?? gif(bytes) ?? jpeg(bytes);
}
