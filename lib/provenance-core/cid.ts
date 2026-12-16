// Copied from 6529-Collections/6529-provenance-app src/cid.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, hexToBytes, keccak256, sha256, type Hex } from "viem";
import { decodeUtf8Strict, parseStrictJson, type JsonValue } from "./jcs";

/**
 * CIDs as the registry stores them: binary CIDv1, 34 to 64 bytes. The registry checks only the
 * length and the leading 0x01; the codec and hash function are the institution's choice.
 */

export const CODEC_NAMES: Record<number, string> = {
  0x55: "raw",
  0x70: "dag-pb",
  0x71: "dag-cbor",
  0x0129: "dag-json",
  0x0200: "json",
};

export const MULTIHASH_NAMES: Record<number, string> = {
  0x00: "identity",
  0x12: "sha2-256",
  0x1b: "keccak-256",
  0x1e: "blake3",
};

export interface DecodedCid {
  version: number;
  codec: number;
  codecName: string;
  hashCode: number;
  hashName: string;
  digest: Uint8Array;
  bytes: Uint8Array;
}

// Multiformats unsigned varints are minimal: a varint longer than one byte never ends in 0x00.
function readVarint(bytes: Uint8Array, offset: number): [value: number, next: number] {
  let value = 0;
  let shift = 0;
  for (let i = offset; i < bytes.length && i < offset + 9; i++) {
    const b = bytes[i] as number;
    value += (b & 0x7f) * 2 ** shift;
    if ((b & 0x80) === 0) {
      if (b === 0 && i > offset) throw new Error("CID: a varint is not minimally encoded");
      return [value, i + 1];
    }
    shift += 7;
  }
  throw new Error("CID: truncated varint");
}

/** Digest lengths of the multihash functions whose length is fixed. */
const DIGEST_LENGTHS: Record<number, number> = { 0x12: 32, 0x1b: 32 };

/** The CID length bounds of the registry's rule CID-1. */
export const MIN_CID_BYTES = 34;
export const MAX_CID_BYTES = 64;

/**
 * Why the registry would refuse these CID bytes, or undefined when it accepts them. Mirrors the
 * contract's rule CID-1: no CID (empty), or 34 to 64 bytes whose first byte is 0x01. The contract
 * checks nothing else, so this does not decode the CID.
 */
export function cidProblem(cid: Hex | Uint8Array): string | undefined {
  const bytes = typeof cid === "string" ? hexToBytes(cid) : cid;
  if (bytes.length === 0) return undefined;
  if (bytes.length < MIN_CID_BYTES || bytes.length > MAX_CID_BYTES)
    return `The CID is ${bytes.length} bytes; the registry takes 34 to 64.`;
  if (bytes[0] !== 0x01)
    return `The CID starts with byte 0x${(bytes[0] as number).toString(16).padStart(2, "0")}; the registry takes only a binary CIDv1, which starts with 0x01.`;
  return undefined;
}

/** The CIDv1 of a CIDv0: dag-pb with the same SHA-256 multihash. */
export function cidV0ToV1(v0: Uint8Array): Uint8Array {
  if (!(v0.length === 34 && v0[0] === 0x12 && v0[1] === 0x20)) throw new Error("CID: not a CIDv0");
  return Uint8Array.from([0x01, 0x70, ...v0]);
}

function writeVarint(value: number): number[] {
  const out: number[] = [];
  let v = value;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return out;
}

export function decodeCidBytes(input: Uint8Array | Hex): DecodedCid {
  const bytes = typeof input === "string" ? hexToBytes(input) : input;
  if (bytes.length === 34 && bytes[0] === 0x12 && bytes[1] === 0x20) {
    return {
      version: 0,
      codec: 0x70,
      codecName: "dag-pb",
      hashCode: 0x12,
      hashName: "sha2-256",
      digest: bytes.slice(2),
      bytes,
    };
  }
  const [version, a] = readVarint(bytes, 0);
  if (version !== 1) throw new Error(`CID: version ${version} is not 1`);
  const [codec, b] = readVarint(bytes, a);
  const [hashCode, c] = readVarint(bytes, b);
  const [len, d] = readVarint(bytes, c);
  if (d + len !== bytes.length)
    throw new Error(`CID: digest length ${len} does not match ${bytes.length - d} bytes`);
  const fixed = DIGEST_LENGTHS[hashCode];
  if (fixed !== undefined && len !== fixed)
    throw new Error(`CID: a ${MULTIHASH_NAMES[hashCode]} digest is ${fixed} bytes, not ${len}`);
  return {
    version,
    codec,
    codecName: CODEC_NAMES[codec] ?? `0x${codec.toString(16)}`,
    hashCode,
    hashName: MULTIHASH_NAMES[hashCode] ?? `0x${hashCode.toString(16)}`,
    digest: bytes.slice(d),
    bytes,
  };
}

const B32 = "abcdefghijklmnopqrstuvwxyz234567";

export function base32Encode(bytes: Uint8Array): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32[(buffer << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Uint8Array {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of text.toLowerCase()) {
    const v = B32.indexOf(ch);
    if (v === -1) throw new Error(`base32: invalid character ${JSON.stringify(ch)}`);
    buffer = (buffer << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
    buffer &= (1 << bits) - 1;
  }
  // RFC 4648 encoders leave fewer than 5 bits over, all zero; anything else is not a canonical
  // encoding of any bytes.
  if (bits >= 5 || buffer !== 0) throw new Error("base32: the text does not end on a byte boundary");
  return Uint8Array.from(out);
}

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Encode(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = `1${out}`;
  }
  return out;
}

export function base58Decode(text: string): Uint8Array {
  let n = 0n;
  for (const ch of text) {
    const v = B58.indexOf(ch);
    if (v === -1) throw new Error(`base58: invalid character ${JSON.stringify(ch)}`);
    n = n * 58n + BigInt(v);
  }
  const out: number[] = [];
  while (n > 0n) {
    out.unshift(Number(n % 256n));
    n /= 256n;
  }
  for (const ch of text) {
    if (ch !== "1") break;
    out.unshift(0);
  }
  return Uint8Array.from(out);
}

/** The text form of a CID: base32 with multibase prefix "b" for CIDv1, base58btc for CIDv0. */
export function cidToString(input: Uint8Array | Hex): string {
  const bytes = typeof input === "string" ? hexToBytes(input) : input;
  if (bytes.length === 34 && bytes[0] === 0x12 && bytes[1] === 0x20) return base58Encode(bytes);
  return `b${base32Encode(bytes)}`;
}

/** The longest CID text `parseCid` and `parseCidV1` read: `0x` and the hex of a `MAX_CID_BYTES` CID. */
export const MAX_CID_TEXT = 2 + 2 * MAX_CID_BYTES;

/**
 * Parses a CID in text form (base32 "b…", or CIDv0 "Qm…") or hex to its binary form. The text's
 * form and the CID's version agree: base32 text is a CIDv1, whose first byte is 0x01, and `Qm` text
 * is a CIDv0, the 34-byte SHA-256 multihash. Hex is the binary form of either version. Throws when
 * they disagree, as for base32 text that wraps a bare CIDv0 multihash. Text over `MAX_CID_TEXT`
 * characters, once trimmed, is refused before it is decoded, since base58 decoding takes time
 * quadratic in the length.
 */
export function parseCid(text: string): Uint8Array {
  const t = text.trim();
  if (t.length > MAX_CID_TEXT)
    throw new Error(`CID: ${t.length} characters is longer than any CID the registry holds`);
  if (/^0x[0-9a-fA-F]*$/.test(t)) {
    if (t.length % 2 !== 0) throw new Error(`CID: hex ${t} has an odd number of digits`);
    return hexToBytes(t as Hex);
  }
  if (t.startsWith("Qm")) {
    const bytes = base58Decode(t);
    if (!(bytes.length === 34 && bytes[0] === 0x12 && bytes[1] === 0x20))
      throw new Error("CID: Qm text is a CIDv0, but it does not decode to a 34-byte SHA-256 multihash");
    return bytes;
  }
  if (t.startsWith("b") || t.startsWith("B")) {
    const bytes = base32Decode(t.slice(1));
    // CID version 1 is the varint 0x01. A bare multihash in base32, such as a CIDv0's 0x12 0x20, is
    // no CID text form, though decodeCidBytes would read its bytes as a CIDv0.
    if (bytes[0] !== 0x01)
      throw new Error(
        `CID: base32 text is a CIDv1, but it decodes to bytes starting 0x${(bytes[0] ?? 0).toString(16).padStart(2, "0")}, not version 1`,
      );
    return bytes;
  }
  throw new Error("CID: only base32 CIDv1 (b...), base58 CIDv0 (Qm...) or hex are read");
}

/**
 * Reads a CID given as text, as a release manifest or a records file gives it, and returns the
 * binary CIDv1 the registry would hold for it. The text is base32 CIDv1 (`b…`), base58btc CIDv0
 * (`Qm…`) or `0x` hex, with no surrounding spaces. Base32 text must be a CIDv1 and `Qm` text a CIDv0
 * (`parseCid`). It must decode to a complete CID: version 1 with a codec and a multihash whose
 * length is its digest's (a fixed-length hash at its length), or a CIDv0, which becomes the dag-pb
 * CIDv1 with the same multihash, so the two forms of one CID compare equal. The result must pass the
 * registry's rule CID-1 (`cidProblem`). The length is checked before anything is decoded. Throws
 * with the reason otherwise; empty text is not a CID.
 */
export function parseCidV1(text: string): Uint8Array {
  if (text.length === 0) throw new Error("CID: the text is empty");
  if (text.length > MAX_CID_TEXT)
    throw new Error(`CID: ${text.length} characters is longer than any CID the registry holds`);
  if (text.trim() !== text) throw new Error("CID: the text has spaces around it");
  const decoded = decodeCidBytes(parseCid(text));
  const v1 = decoded.version === 0 ? cidV0ToV1(decoded.bytes) : decoded.bytes;
  const problem = cidProblem(v1);
  if (problem) throw new Error(problem);
  return v1;
}

/** Binary CIDv1 of a single raw IPFS block holding exactly these bytes: 0x01 0x55 0x12 0x20 ‖ SHA-256. */
export function rawCidV1(bytes: Uint8Array): Uint8Array {
  const digest = hexToBytes(sha256(bytes));
  return Uint8Array.from([0x01, 0x55, 0x12, 0x20, ...digest]);
}

/**
 * The UnixFS import settings this package reproduces: CIDv1, raw leaves, a fixed 1 MiB chunker and
 * the balanced layout, the settings of `ipfs add --cid-version=1 --raw-leaves --chunker=size-1048576`
 * and of 6529's add endpoint. A file up to `UNIXFS_CHUNK_BYTES` is one raw block, so its CID is
 * `rawCidV1`. A larger file is a dag-pb root over raw leaves of `UNIXFS_CHUNK_BYTES` each.
 */
export const UNIXFS_CHUNK_BYTES = 1024 * 1024;
/** Links per dag-pb node in the balanced layout. One root covers up to 174 leaves, 174 MiB. */
export const UNIXFS_MAX_LINKS = 174;
/** The largest file `unixfsFileCidV1` can address: one root over `UNIXFS_MAX_LINKS` leaves. */
export const UNIXFS_MAX_FILE_BYTES = UNIXFS_CHUNK_BYTES * UNIXFS_MAX_LINKS;

function pbField(field: number, wireType: 0 | 2, payload: number[]): number[] {
  const key = writeVarint((field << 3) | wireType);
  return wireType === 2 ? [...key, ...writeVarint(payload.length), ...payload] : [...key, ...payload];
}

/**
 * Binary CIDv1 of a file added to IPFS with the settings above (`UNIXFS_CHUNK_BYTES`). Up to 1 MiB
 * this is `rawCidV1(bytes)`. Above it, the CID of a dag-pb root whose links name the raw leaves in
 * order, each link with an empty name and the leaf's size, and whose UnixFS data is a File with the
 * total size and each leaf's size. Throws above `UNIXFS_MAX_FILE_BYTES`, where the balanced layout
 * adds a second level this package does not build.
 */
export function unixfsFileCidV1(bytes: Uint8Array): Uint8Array {
  if (bytes.length <= UNIXFS_CHUNK_BYTES) return rawCidV1(bytes);
  if (bytes.length > UNIXFS_MAX_FILE_BYTES)
    throw new Error(
      `UnixFS: ${bytes.length} bytes is over the ${UNIXFS_MAX_FILE_BYTES} a single root of ${UNIXFS_MAX_LINKS} leaves holds.`,
    );
  const links: number[] = [];
  const sizes: number[] = [];
  for (let off = 0; off < bytes.length; off += UNIXFS_CHUNK_BYTES) {
    const leaf = bytes.subarray(off, off + UNIXFS_CHUNK_BYTES);
    sizes.push(leaf.length);
    const link = [
      ...pbField(1, 2, Array.from(rawCidV1(leaf))),
      ...pbField(2, 2, []),
      ...pbField(3, 0, writeVarint(leaf.length)),
    ];
    links.push(...pbField(2, 2, link));
  }
  const unixfs = [
    ...pbField(1, 0, writeVarint(2)),
    ...pbField(3, 0, writeVarint(bytes.length)),
    ...sizes.flatMap((s) => pbField(4, 0, writeVarint(s))),
  ];
  const node = Uint8Array.from([...links, ...pbField(1, 2, unixfs)]);
  return encodeCidV1(0x70, 0x12, hexToBytes(sha256(node)));
}

/** Binary CIDv1 with any codec and multihash code over a given digest. */
export function encodeCidV1(codec: number, hashCode: number, digest: Uint8Array): Uint8Array {
  return Uint8Array.from([
    1,
    ...writeVarint(codec),
    ...writeVarint(hashCode),
    ...writeVarint(digest.length),
    ...digest,
  ]);
}

/**
 * Codecs whose CID addresses one block: raw, dag-cbor, dag-json and json. The block is the content
 * bytes themselves, so the CID's multihash is the hash of those bytes.
 */
export const SINGLE_BLOCK_CODECS: ReadonlySet<number> = new Set([0x55, 0x71, 0x0129, 0x0200]);

/**
 * Whether bytes can be checked against a CID without an IPFS node: true for a CIDv1 of a
 * single-block codec (`SINGLE_BLOCK_CODECS`) whose multihash is SHA-256, Keccak-256 or identity.
 * `cidMatchesBytes` compares the multihash with the bytes, and `blockDecodeProblem` says whether
 * the bytes decode under the codec; a CID addresses the bytes as its codec says only when both
 * hold. A dag-pb CID addresses a UnixFS graph: a file added with the settings `unixfsFileCidV1`
 * reproduces can be checked by recomputing that CID, and any other graph needs its blocks.
 */
export function cidCoversBytes(cid: DecodedCid): boolean {
  return (
    cid.version === 1 &&
    SINGLE_BLOCK_CODECS.has(cid.codec) &&
    (cid.hashCode === 0x12 || cid.hashCode === 0x1b || cid.hashCode === 0x00)
  );
}

/**
 * Whether the multihash of a CID that `cidCoversBytes` accepts names exactly these bytes: its
 * digest is their SHA-256 or Keccak-256, or, for the identity multihash, the bytes themselves. It
 * does not decode the bytes under the codec; `blockDecodeProblem` does. Throws for a CID
 * `cidCoversBytes` refuses.
 */
export function cidMatchesBytes(cid: DecodedCid, bytes: Uint8Array): boolean {
  if (!cidCoversBytes(cid))
    throw new Error(
      `CID: a ${cid.codecName} CID with the ${cid.hashName} multihash cannot be checked from bytes`,
    );
  if (cid.hashCode === 0x00) {
    if (cid.digest.length !== bytes.length) return false;
    return cid.digest.every((b, i) => b === bytes[i]);
  }
  const computed = cid.hashCode === 0x12 ? sha256(bytes) : keccak256(bytes);
  return bytesToHex(cid.digest) === computed;
}

/** The deepest arrays, objects and maps nest in a json, dag-json or dag-cbor block the package decodes. */
export const BLOCK_MAX_DEPTH = 512;

/**
 * Why bytes do not decode as one block of a single-block codec, or undefined when they do. The
 * package reads each codec by its strict rules, and bytes it cannot read count as not decoding:
 *
 * - raw (`0x55`): any bytes.
 * - json (`0x0200`): UTF-8 JSON with no byte order mark, read under I-JSON: no duplicate member
 *   name and no lone surrogate.
 * - dag-json (`0x0129`): the same, with no member named `/` anywhere. DAG-JSON reserves that name
 *   for links and bytes, which the package does not decode.
 * - dag-cbor (`0x71`): exactly one DAG-CBOR item. Lengths are definite, and every integer and
 *   length takes its shortest form. Map keys are UTF-8 text strings, sorted by length and then
 *   bytewise, with no duplicate. Text is UTF-8. A float is 64-bit and neither NaN, infinite nor
 *   negative zero.
 *   The only simple values are false, true and null. The only tag is 42, around a byte string of
 *   0x00 followed by a CID that `decodeCidBytes` reads.
 *
 * Arrays, objects and maps nest at most `BLOCK_MAX_DEPTH` deep. Any other codec gives a problem.
 */
export function blockDecodeProblem(codec: number, bytes: Uint8Array): string | undefined {
  if (codec === 0x55) return undefined;
  if (codec === 0x0200 || codec === 0x0129) {
    const name = codec === 0x0200 ? "json" : "dag-json";
    let value: JsonValue;
    try {
      value = parseStrictJson(decodeUtf8Strict(bytes), { maxDepth: BLOCK_MAX_DEPTH });
    } catch (e) {
      return `the bytes are not ${name}: ${(e as Error).message}`;
    }
    if (codec === 0x0129 && hasSlashMember(value))
      return "the bytes hold a member named /, which dag-json reserves for links and bytes the package does not decode";
    return undefined;
  }
  if (codec === 0x71) return dagCborProblem(bytes);
  return `the package does not decode the codec 0x${codec.toString(16)}`;
}

function hasSlashMember(root: JsonValue): boolean {
  const stack: JsonValue[] = [root];
  while (stack.length) {
    const v = stack.pop()!;
    if (Array.isArray(v)) for (const x of v) stack.push(x);
    else if (v !== null && typeof v === "object") {
      if (Object.prototype.hasOwnProperty.call(v, "/")) return true;
      for (const x of Object.values(v)) stack.push(x);
    }
  }
  return false;
}

const utf8Fatal = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

class DagCborError extends Error {}

function dagCborProblem(bytes: Uint8Array): string | undefined {
  let i = 0;
  const fail = (why: string, at = i): never => {
    throw new DagCborError(`the bytes are not dag-cbor: ${why} at byte ${at}`);
  };
  // An item's head: its major type, its additional information and its argument, a number or,
  // past 2^53 - 1, a bigint.
  const head = (): { major: number; info: number; arg: number | bigint; start: number } => {
    const start = i;
    if (i >= bytes.length) fail("the bytes end inside an item");
    const b = bytes[i++]!;
    const major = b >> 5;
    const info = b & 0x1f;
    if (info < 24) return { major, info, arg: info, start };
    const size = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : 0;
    if (size === 0)
      fail(info === 31 ? "an indefinite length" : `the reserved additional information ${info}`, start);
    if (i + size > bytes.length) fail("the bytes end inside an item's head", start);
    let arg = 0n;
    for (let k = 0; k < size; k++) arg = (arg << 8n) | BigInt(bytes[i++]!);
    // A float is read by its bits; every other argument must need the width it takes.
    if (major !== 7) {
      const floor = size === 1 ? 24n : size === 2 ? 0x100n : size === 4 ? 0x10000n : 0x100000000n;
      if (arg < floor) fail("an integer or length not in its shortest form", start);
    }
    return { major, info, arg: arg <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(arg) : arg, start };
  };
  // Every byte, element or entry takes at least one byte, so a length past what is left is wrong,
  // and a hostile length never sizes a loop or an allocation.
  const length = (arg: number | bigint, start: number): number => {
    if (typeof arg === "bigint" || arg > bytes.length - i) fail("a length past the end of the bytes", start);
    return arg as number;
  };
  const text = (start: number, n: number): Uint8Array => {
    const out = bytes.subarray(i, i + n);
    try {
      utf8Fatal.decode(out);
    } catch {
      fail("text that is not UTF-8", start);
    }
    i += n;
    return out;
  };
  const item = (depth: number): void => {
    const { major, info, arg, start } = head();
    switch (major) {
      case 0:
      case 1:
        return;
      case 2:
        i += length(arg, start);
        return;
      case 3:
        text(start, length(arg, start));
        return;
      case 4:
      case 5: {
        if (depth >= BLOCK_MAX_DEPTH) fail(`arrays and maps nested deeper than ${BLOCK_MAX_DEPTH}`, start);
        const n = length(arg, start);
        let previous: Uint8Array | undefined;
        for (let k = 0; k < n; k++) {
          if (major === 5) {
            const key = head();
            if (key.major !== 3) fail("a map key that is not a text string", key.start);
            const keyBytes = text(key.start, length(key.arg, key.start));
            if (previous !== undefined && compareKeys(previous, keyBytes) >= 0)
              fail("a map key out of order or repeated; keys sort by length, then bytewise", key.start);
            previous = keyBytes;
          }
          item(depth + 1);
        }
        return;
      }
      case 6: {
        if (arg !== 42) fail(`the tag ${String(arg)}; dag-cbor has tag 42 only`, start);
        const link = head();
        if (link.major !== 2) fail("tag 42 around something other than a byte string", link.start);
        const n = length(link.arg, link.start);
        const cid = bytes.subarray(i, i + n);
        if (cid[0] !== 0x00) fail("a link whose bytes do not start with 0x00", link.start);
        try {
          decodeCidBytes(cid.subarray(1));
        } catch (e) {
          fail(`a link that is not a CID: ${(e as Error).message}`, link.start);
        }
        i += n;
        return;
      }
      default:
        if (info === 20 || info === 21 || info === 22) return;
        if (info === 27) {
          if (((BigInt(arg) >> 52n) & 0x7ffn) === 0x7ffn) fail("NaN or an infinity", start);
          // The specification's strictness rules refuse -0.0; zero is 0x0000000000000000.
          if (BigInt(arg) === 0x8000000000000000n) fail("negative zero", start);
          return;
        }
        // The DAG-CBOR specification's strictness rules encode every float in 64 bits, never in
        // the half or single form that would hold the same value.
        if (info === 25 || info === 26) fail("a float of fewer than 64 bits", start);
        fail(info === 23 ? "undefined" : "a simple value other than false, true and null", start);
    }
  };
  try {
    item(0);
    if (i !== bytes.length) fail(`${bytes.length - i} bytes after the item`);
  } catch (e) {
    if (e instanceof DagCborError) return e.message;
    throw e;
  }
  return undefined;
}

// DAG-CBOR's map key order: the shorter key first, then bytewise.
function compareKeys(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k]! - b[k]!;
  return 0;
}

export function hex(bytes: Uint8Array): Hex {
  return bytesToHex(bytes);
}

/** The 43-character base64url Arweave transaction ID of 32 raw bytes. */
export function arweaveIdToString(id: Hex): string {
  const bytes = hexToBytes(id);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * The 32 bytes of an Arweave transaction ID given as its 43 base64url characters, unpadded. Only
 * that form is read: whitespace, padding and the `+` and `/` of standard base64 are refused, and so
 * is a last character that sets either of the 2 bits past the 32nd byte. `atob` would ignore those
 * bits, so 4 texts would read as one ID.
 */
export function arweaveIdFromString(text: string): Hex {
  if (text.length !== 43)
    throw new Error(
      `Arweave ID: ${text.length} characters, expected 43 base64url characters without padding`,
    );
  if (!/^[A-Za-z0-9_-]{43}$/.test(text))
    throw new Error(
      `Arweave ID: ${JSON.stringify(text)} holds a character outside base64url's A-Z, a-z, 0-9, "-" and "_"`,
    );
  const bin = atob(`${text.replace(/-/g, "+").replace(/_/g, "/")}=`);
  const id = bytesToHex(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  // 43 characters carry 258 bits; the canonical text of the 32 bytes leaves the last 2 at zero.
  if (arweaveIdToString(id) !== text)
    throw new Error(
      `Arweave ID: ${text} sets bits past its 32 bytes in its last character, so no ID has this text; check it for a typo`,
    );
  return id;
}

export const ZERO32: Hex = "0x0000000000000000000000000000000000000000000000000000000000000000";
