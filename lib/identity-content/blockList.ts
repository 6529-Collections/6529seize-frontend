import { bytesToHex, hexToBytes, sha256, type Hex } from "viem";
import {
  base32Encode,
  base58Decode,
  base58Encode,
  decodeCidBytes,
  parseCid,
} from "@/lib/provenance-core/cid";

/**
 * 6529's block list: an IPFS compact denylist (IPIP-383, a `.deny` file),
 * read by the same rules as a node reads it. Content is blocked by its
 * sha2-256 digest, so a raw block, a dag-pb CID and a CIDv0 with the same
 * digest are blocked alike.
 */
export interface BlockList {
  /** Digests that `/ipfs/<CID>` rules block. */
  readonly digests: ReadonlySet<Hex>;
  /** IPIP-383 double hashes (`//Qm…`): sha2-256 of a content's CIDv0 text. */
  readonly hashed: ReadonlySet<Hex>;
  /**
   * The older double hashes (`//` and 64 hex digits): sha2-256 of a
   * content's raw CIDv1 text and a slash.
   */
  readonly legacy: ReadonlySet<Hex>;
}

export const EMPTY_BLOCK_LIST: BlockList = {
  digests: new Set(),
  hashed: new Set(),
  legacy: new Set(),
};

export const BLOCK_LIST_MAX_BYTES = 8 * 1024 * 1024;
/** The header's `---` line starts before this byte of the file, or there is no header. */
const HEADER_SCAN_BYTES = 1024 * 1024;
const LINE_MAX_BYTES = 4096;
const RULE_LINES_MAX = 1_048_576;
const SHA2_256 = 0x12;
const U64_MAX = 18_446_744_073_709_551_615n;
const CID_TEXT = /^(?:b[a-z2-7]+|Qm[1-9A-HJ-NP-Za-km-z]{44})$/;
const LEGACY_HASH = /^[0-9a-f]{64}$/;
/** base58btc text short enough to be a 34-byte multihash. */
const HASHED_TEXT = /^[1-9A-HJ-NP-Za-km-z]{1,50}$/;
// Unicode White_Space, which a node trims. Unlike JavaScript's trim(), it
// keeps a byte order mark, so a file starting with one has no `version` key.
const WHITE =
  "\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const EDGE_SPACE = new RegExp(`^[${WHITE}]+|[${WHITE}]+$`, "g");
const LEADING_SPACE = new RegExp(`^[${WHITE}]+`);
const SPACE = new RegExp(`[${WHITE}]+`);

const ENCODER = new TextEncoder();
const trimSpace = (value: string) => value.replace(EDGE_SPACE, "");
const utf8Length = (value: string) => ENCODER.encode(value).length;
const hashOfText = (text: string) => sha256(ENCODER.encode(text));

/** Whether the list blocks content with this sha2-256 digest, by any rule. */
export function isBlocked(list: BlockList, digest: Hex): boolean {
  const key = digest.toLowerCase() as Hex;
  if (list.digests.has(key)) {
    return true;
  }
  const bytes = hexToBytes(key);
  if (
    list.hashed.size > 0 &&
    list.hashed.has(
      hashOfText(base58Encode(Uint8Array.from([0x12, 0x20, ...bytes])))
    )
  ) {
    return true;
  }
  return (
    list.legacy.size > 0 &&
    list.legacy.has(
      hashOfText(
        `b${base32Encode(Uint8Array.from([0x01, 0x55, 0x12, 0x20, ...bytes]))}/`
      )
    )
  );
}

/**
 * The sha2-256 digest a CID names, or null. Read are lower-case base32
 * CIDv1 (`b…`, any codec) and 46-character base58 CIDv0 (`Qm…`), each
 * exactly as its bytes encode, with a 32-byte sha2-256 digest and nothing
 * after it.
 */
export function cidDigest(text: string): Hex | null {
  if (!CID_TEXT.test(text)) {
    return null;
  }
  try {
    const cid = decodeCidBytes(parseCid(text));
    return cid.hashCode === SHA2_256 && cid.digest.length === 32
      ? bytesToHex(cid.digest)
      : null;
  } catch {
    return null;
  }
}

/** The index of the header's `---` line, or -1 for a file with no header. */
function headerEnd(rawLines: readonly string[]): number {
  let offset = 0;
  for (let index = 0; index < rawLines.length; index++) {
    if (offset >= HEADER_SCAN_BYTES) {
      return -1;
    }
    const raw = rawLines[index] ?? "";
    if ((raw.endsWith("\r") ? raw.slice(0, -1) : raw) === "---") {
      return index;
    }
    // Offsets count bytes as the file has them, CRs included.
    offset += utf8Length(raw) + 1;
  }
  return -1;
}

/** A header line's key and value: both trimmed, the value then stripped of quotes. */
function keyValue(
  line: string
): { readonly key: string; readonly value: string } | null {
  const colon = line.indexOf(":");
  if (colon < 0) {
    return null;
  }
  return {
    key: trimSpace(line.slice(0, colon)),
    value: trimSpace(line.slice(colon + 1)).replace(/^["']+|["']+$/g, ""),
  };
}

/** Empty lines and comments, which a header skips. */
const isSkippedHeaderLine = (line: string) =>
  trimSpace(line) === "" || line.replace(LEADING_SPACE, "").startsWith("#");

/** The value of a `hints:` map's `double_hash_fn` line, in ASCII lower case. */
function hashFnHint(line: string, inHints: boolean): string | null {
  const entry = inHints ? keyValue(line) : null;
  return entry?.key === "double_hash_fn"
    ? entry.value.replace(/[A-Z]/g, (letter) => letter.toLowerCase())
    : null;
}

/**
 * A top-level header line's key. Throws when the line refuses the whole
 * file: it has no `:`, or gives a `version` other than 1 or a `sequence`
 * that is not a decimal u64.
 */
function topLevelKey(line: string): string {
  const entry = keyValue(line);
  if (entry === null) {
    throw new Error("A block list header line has no key.");
  }
  if (entry.key === "version" && entry.value !== "1") {
    throw new Error("The block list is not version 1.");
  }
  if (
    entry.key === "sequence" &&
    !(/^\+?[0-9]+$/.test(entry.value) && BigInt(entry.value) <= U64_MAX)
  ) {
    throw new Error("The block list's sequence is not a number.");
  }
  return entry.key;
}

/**
 * Reads the header and says whether legacy double hashes are read: only
 * while the `hints:` map names no double_hash_fn, or names sha2-256.
 * Throws when a line refuses the whole file.
 */
function readHeader(lines: readonly string[]): boolean {
  let inHints = false;
  let hashFn: string | null = null;
  for (const line of lines) {
    if (isSkippedHeaderLine(line)) {
      continue;
    }
    // An indented line belongs to the map above it; only hints is read.
    if (/^[ \t]/.test(line)) {
      hashFn = hashFnHint(line, inHints) ?? hashFn;
    } else {
      inHints = topLevelKey(line) === "hints";
    }
  }
  return hashFn === null || hashFn === "sha2-256" || hashFn === "sha256";
}

type RuleKind = keyof BlockList;

/** The key a double-hash rule names, or null for one it skips. */
function doubleHash(
  value: string,
  readsLegacy: boolean
): { readonly kind: RuleKind; readonly key: Hex } | null {
  if (LEGACY_HASH.test(value)) {
    return readsLegacy ? { kind: "legacy", key: `0x${value}` } : null;
  }
  if (!HASHED_TEXT.test(value)) {
    return null;
  }
  const bytes = base58Decode(value);
  return bytes.length === 34 && bytes[0] === 0x12 && bytes[1] === 0x20
    ? { kind: "hashed", key: bytesToHex(bytes.slice(2)) }
    : null;
}

/**
 * The rule an item line gives, or null for a line it skips. Read are
 * `/ipfs/<CID>`, `/ipfs/<CID>/*` and double hashes (`//…`): the line's
 * first word once a leading `!`, which unblocks, is taken off. Words after
 * it are hints. Bare CIDs, other paths and `/ipns/` rules are skipped.
 */
function itemRule(
  line: string,
  readsLegacy: boolean
): {
  readonly kind: RuleKind;
  readonly key: Hex;
  readonly blocked: boolean;
} | null {
  const unblock = line.startsWith("!");
  const path =
    (unblock ? line.slice(1) : line)
      .replace(LEADING_SPACE, "")
      .split(SPACE)[0] ?? "";
  if (path.startsWith("//")) {
    const hashed = doubleHash(path.slice(2), readsLegacy);
    return hashed === null ? null : { ...hashed, blocked: !unblock };
  }
  if (!path.startsWith("/ipfs/")) {
    return null;
  }
  const target = path.slice("/ipfs/".length);
  const digest = cidDigest(
    target.endsWith("/*") ? target.slice(0, -2) : target
  );
  return digest === null
    ? null
    : { kind: "digests", key: digest, blocked: !unblock };
}

/**
 * What a `.deny` file blocks. Within each kind of rule, the last line
 * naming a key decides; `!` unblocks only a rule of its own kind.
 *
 * Throws when the whole file is refused: over 8 MiB or not UTF-8; a header
 * line with no `:`, a `version` other than 1, or a `sequence` that is not a
 * decimal u64; or over 1,048,576 rule lines, skipped ones included. Every
 * other rule it can't read is skipped.
 */
export function parseBlockList(bytes: Uint8Array): BlockList {
  if (bytes.length > BLOCK_LIST_MAX_BYTES) {
    throw new Error("The block list is over 8 MiB.");
  }
  // A byte order mark is kept, as a node keeps it.
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
  const rawLines = text.split("\n");
  const lines = rawLines.map((raw) =>
    raw.endsWith("\r") ? raw.slice(0, -1) : raw
  );
  const end = headerEnd(rawLines);
  const readsLegacy = readHeader(lines.slice(0, Math.max(0, end)));
  const items = lines
    .slice(end + 1)
    .map(trimSpace)
    .filter((line) => line !== "" && !line.startsWith("#"));
  if (items.length > RULE_LINES_MAX) {
    throw new Error("The block list has too many lines.");
  }
  const rules: Record<RuleKind, Map<Hex, boolean>> = {
    digests: new Map(),
    hashed: new Map(),
    legacy: new Map(),
  };
  for (const line of items) {
    const rule =
      utf8Length(line) <= LINE_MAX_BYTES ? itemRule(line, readsLegacy) : null;
    if (rule !== null) {
      rules[rule.kind].set(rule.key, rule.blocked);
    }
  }
  const blockedKeys = (kind: RuleKind) =>
    new Set(
      [...rules[kind]].filter(([, blocked]) => blocked).map(([key]) => key)
    );
  return {
    digests: blockedKeys("digests"),
    hashed: blockedKeys("hashed"),
    legacy: blockedKeys("legacy"),
  };
}
