import { bytesToHex, type Hex } from "viem";
import { decodeCidBytes, parseCid } from "@/lib/provenance-core/cid";

/**
 * 6529's block list: an IPFS compact denylist (IPIP-383, a `.deny` file),
 * read by the same rules as a node reads it. A CID is blocked by its
 * sha2-256 digest, so a raw block, a dag-pb CID and a CIDv0 with the same
 * digest are blocked alike.
 */

export const BLOCK_LIST_MAX_BYTES = 8 * 1024 * 1024;
/** The header's `---` line starts before this byte of the file, or there is no header. */
const HEADER_SCAN_BYTES = 1024 * 1024;
const LINE_MAX_BYTES = 4096;
const RULE_LINES_MAX = 1_048_576;
const SHA2_256 = 0x12;
const U64_MAX = 18_446_744_073_709_551_615n;
const CID_TEXT = /^(?:b[a-z2-7]+|Qm[1-9A-HJ-NP-Za-km-z]{44})$/;
// Unicode White_Space, which a node trims. Unlike JavaScript's trim(), it
// keeps a byte order mark, so a file starting with one has no `version` key.
const WHITE =
  "\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const EDGE_SPACE = new RegExp(`^[${WHITE}]+|[${WHITE}]+$`, "g");
const SPACE = new RegExp(`[${WHITE}]+`);

const trimSpace = (value: string) => value.replace(EDGE_SPACE, "");
const ENCODER = new TextEncoder();
const utf8Length = (value: string) => ENCODER.encode(value).length;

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

const unquoted = (value: string) =>
  /^"[^]*"$|^'[^]*'$/.test(value) ? value.slice(1, -1) : value;

/** Throws when a header line refuses the whole file. */
function checkHeaderLine(line: string) {
  // Empty lines, comments and indented lines (such as a hints map) are
  // skipped.
  if (line === "" || line.startsWith("#") || /^[ \t]/.test(line)) {
    return;
  }
  const colon = line.indexOf(":");
  if (colon < 0) {
    throw new Error("A block list header line has no key.");
  }
  const key = line.slice(0, colon).replace(/^ +| +$/g, "");
  const value = unquoted(line.slice(colon + 1).replace(/^ +| +$/g, ""));
  if (key === "version" && value !== "1") {
    throw new Error("The block list is not version 1.");
  }
  if (
    key === "sequence" &&
    !(/^\+?[0-9]+$/.test(value) && BigInt(value) <= U64_MAX)
  ) {
    throw new Error("The block list's sequence is not a number.");
  }
}

/**
 * The rule an item line gives, or null for a line it skips. Read are
 * `/ipfs/<CID>`, `/ipfs/<CID>/*` and `!/ipfs/<CID>`, each with optional
 * space-separated hints after it. Bare CIDs, other paths, `/ipns/` and
 * double-hashed (`//`) rules are skipped.
 */
function itemRule(
  line: string
): { readonly digest: Hex; readonly blocked: boolean } | null {
  const rule = line.split(SPACE)[0] ?? "";
  const unblock = rule.startsWith("!");
  const path = unblock ? rule.slice(1) : rule;
  if (!path.startsWith("/ipfs/")) {
    return null;
  }
  const target = path.slice("/ipfs/".length);
  const cid = target.endsWith("/*") ? target.slice(0, -2) : target;
  const digest = cidDigest(cid);
  return digest === null ? null : { digest, blocked: !unblock };
}

/**
 * The digests a `.deny` file blocks. The last line naming a digest decides.
 *
 * Throws when the whole file is refused: over 8 MiB or not UTF-8; a header
 * line with no `:`, a `version` other than 1, or a `sequence` that is not a
 * decimal u64; or over 1,048,576 rule lines, skipped ones included. Every
 * other rule it can't read is skipped.
 */
export function parseBlockList(bytes: Uint8Array): ReadonlySet<Hex> {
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
  lines.slice(0, Math.max(0, end)).forEach(checkHeaderLine);
  const items = lines
    .slice(end + 1)
    .map(trimSpace)
    .filter((line) => line !== "" && !line.startsWith("#"));
  if (items.length > RULE_LINES_MAX) {
    throw new Error("The block list has too many lines.");
  }
  const rules = new Map<Hex, boolean>();
  for (const line of items) {
    const rule = utf8Length(line) <= LINE_MAX_BYTES ? itemRule(line) : null;
    if (rule !== null) {
      rules.set(rule.digest, rule.blocked);
    }
  }
  return new Set(
    [...rules].filter(([, blocked]) => blocked).map(([digest]) => digest)
  );
}
