// Copied from 6529-Collections/6529-provenance-app src/fileIndex.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, hexToBytes, type Hex } from "viem";
import {
  blockDecodeProblem,
  cidCoversBytes,
  cidMatchesBytes,
  cidToString,
  cidV0ToV1,
  decodeCidBytes,
  encodeCidV1,
  parseCidV1,
  UNIXFS_CHUNK_BYTES,
  UNIXFS_MAX_FILE_BYTES,
  unixfsFileCidV1,
  type DecodedCid,
} from "./cid";
import { fetchContent, type FetchAttempt, type FetchContentOptions } from "./fetchContent";
import { canonicalizeValue, decodeUtf8Strict, parseStrictJson, type JsonValue } from "./jcs";

// A release's file index is the JSON document its `rootCid` names: each file path mapped to the
// file's SHA-256, size and CID, in the format profile/docs/file-index.md gives.

/** The `kind` every file index carries. */
export const FILE_INDEX_KIND = "6529-provenance file index v1";

/** One file of a file index. */
export interface FileIndexEntry {
  /** 64 lowercase hex digits, without `0x`. */
  sha256: string;
  /** The file's size, a non-negative safe integer. */
  bytes: number;
  /** The base32 CIDv1 the file was added under. */
  cid: string;
}

/** A file index that `verifyFileIndex` checked. */
export interface FileIndex {
  kind: typeof FILE_INDEX_KIND;
  catalog?: string;
  /**
   * Each path, in the index's order, mapped to its entry. The object has no prototype, so
   * `files["toString"]` is a listed path or undefined; use `Object.hasOwn(files, path)`, since
   * `files.hasOwnProperty` does not exist.
   */
  files: Readonly<Record<string, FileIndexEntry>>;
}

/**
 * - `verified`: the bytes are the ones the root CID addresses, and they are a file index in
 *   RFC 8785 form whose fields follow the format.
 * - `mismatch`: the package checks this kind of root CID, and the bytes do not give it.
 * - `unsupported`: the package cannot check bytes against this root CID, so the bytes were not used:
 *   another codec or hash function, or bytes that hash to a dag-cbor, dag-json or json root CID
 *   without decoding under its codec.
 * - `invalid`: the bytes are the ones the root CID addresses, but they are not a valid file index.
 */
export type FileIndexStatus = "verified" | "mismatch" | "unsupported" | "invalid";

/**
 * How bytes are checked against a root CID. `single-block`: a CIDv1 of a single-block codec
 * (`cidCoversBytes`), whose multihash is checked against the bytes. `unixfs`: a dag-pb SHA-256 root,
 * rebuilt from the bytes with `unixfsFileCidV1`'s import settings: CIDv1, raw leaves, 1 MiB chunks
 * and the balanced layout.
 */
export type FileIndexLayout = "single-block" | "unixfs";

export interface FileIndexResult {
  status: FileIndexStatus;
  /** How the bytes were checked against the root CID; undefined when the package cannot check it. */
  layout?: FileIndexLayout | undefined;
  /** The root CID's codec name, such as `raw` or `dag-pb`, when the CID decodes. */
  codec?: string | undefined;
  /** The size of the bytes checked; undefined when no bytes were fetched. */
  size?: number | undefined;
  /**
   * Why the status is not `verified`; empty when it is. At most `FILE_INDEX_MAX_PROBLEMS`, then
   * one line with the count of the rest.
   */
  problems: string[];
  /** The index, only when the status is `verified`. */
  index?: FileIndex | undefined;
}

/** The most problems a result lists one by one. */
export const FILE_INDEX_MAX_PROBLEMS = 20;

const SHA256_HEX = /^[0-9a-f]{64}$/;
const BASE32_CID = /^b[a-z2-7]+$/;
// C0 controls and DEL: a path is a name for people and file systems, never a control sequence.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

/**
 * Why a file index path breaks the format, or undefined when it follows it. A path is relative,
 * with `/` between its segments. It does not start with `/`, holds no backslash and no control
 * character (U+0000 to U+001F, U+007F), and every segment is non-empty and neither `.` nor `..`, so
 * `a//b` and `a/` are refused.
 */
export function fileIndexPathProblem(path: string): string | undefined {
  if (path.length === 0) return "the path is empty";
  if (path.includes("\\")) return "the path holds a backslash; segments are separated by /";
  if (CONTROL.test(path)) return "the path holds a control character";
  if (path.startsWith("/")) return "the path starts with /; it must be relative";
  for (const segment of path.split("/")) {
    if (segment === "") return "the path has an empty segment";
    if (segment === "." || segment === "..") return `the path has a ${segment} segment`;
  }
  return undefined;
}

type RootCheck =
  | { kind: "unsupported"; codec?: string | undefined; problem: string }
  | { kind: FileIndexLayout; codec: string; decoded: DecodedCid };

/** Which check a root CID gets, decided from the CID alone. */
function rootCheck(rootCid: Hex | Uint8Array): RootCheck {
  let decoded: DecodedCid;
  try {
    decoded = decodeCidBytes(rootCid);
  } catch (e) {
    return { kind: "unsupported", problem: `the root CID does not decode: ${(e as Error).message}` };
  }
  if (cidCoversBytes(decoded)) return { kind: "single-block", codec: decoded.codecName, decoded };
  if (decoded.codec === 0x70 && decoded.hashCode === 0x12)
    return { kind: "unixfs", codec: decoded.codecName, decoded };
  return {
    kind: "unsupported",
    codec: decoded.codecName,
    problem:
      `the root CID is ${decoded.codecName} over ${decoded.hashName}; the package checks a ` +
      "single-block CID (raw, dag-cbor, dag-json or json) over SHA-256, Keccak-256 or identity, " +
      "and a dag-pb root over SHA-256",
  };
}

/** Whether the bytes are the ones a supported root CID addresses: undefined when they are. */
function rootMismatch(
  check: Exclude<RootCheck, { kind: "unsupported" }>,
  bytes: Uint8Array,
): string | undefined {
  if (check.kind === "single-block")
    return cidMatchesBytes(check.decoded, bytes)
      ? undefined
      : `the bytes do not hash to the root CID's ${check.decoded.hashName} digest`;
  const root = check.decoded.version === 0 ? cidV0ToV1(check.decoded.bytes) : check.decoded.bytes;
  if (bytesToHex(unixfsFileCidV1(bytes)) === bytesToHex(root)) return undefined;
  return (
    "the bytes do not rebuild the dag-pb root with CIDv1, raw leaves, 1 MiB chunks and the balanced " +
    "layout: they are other bytes, or the index was added with other import settings"
  );
}

const isObject = (v: unknown): v is { [key: string]: JsonValue } =>
  v !== null && typeof v === "object" && !Array.isArray(v);

function entryProblems(path: string, e: JsonValue | undefined): string[] {
  // A hostile index can hold paths of any length; a problem line names at most 200 characters.
  const at =
    path.length > 200
      ? `files[${JSON.stringify(path.slice(0, 200))}, ${path.length} characters]`
      : `files[${JSON.stringify(path)}]`;
  const out: string[] = [];
  const pathProblem = fileIndexPathProblem(path);
  if (pathProblem) out.push(`${at}: ${pathProblem}`);
  if (!isObject(e)) return [...out, `${at} is not an object`];
  for (const key of Object.keys(e))
    if (key !== "sha256" && key !== "bytes" && key !== "cid") out.push(`${at} has an unknown field ${key}`);
  const { sha256, bytes, cid } = e;
  const shaOk = typeof sha256 === "string" && SHA256_HEX.test(sha256);
  if (!shaOk) out.push(`${at}.sha256 is not 64 lowercase hex digits`);
  const bytesOk = typeof bytes === "number" && Number.isSafeInteger(bytes) && bytes >= 0;
  if (!bytesOk) out.push(`${at}.bytes is not a non-negative safe integer`);
  let cidOk = false;
  if (typeof cid !== "string" || !BASE32_CID.test(cid))
    out.push(`${at}.cid is not lowercase base32 CIDv1 text`);
  else
    try {
      parseCidV1(cid);
      cidOk = true;
    } catch (err) {
      out.push(`${at}.cid does not parse: ${(err as Error).message}`);
    }
  // The format adds every file with raw leaves and 1 MiB chunks, so a file up to 1 MiB is one raw
  // block whose CID follows from its SHA-256.
  if (shaOk && bytesOk && cidOk && (bytes as number) <= UNIXFS_CHUNK_BYTES) {
    const raw = cidToString(encodeCidV1(0x55, 0x12, hexToBytes(`0x${sha256 as string}`)));
    if (raw !== cid) out.push(`${at}.cid is not the raw CIDv1 of its sha256, as a file up to 1 MiB must be`);
  }
  return out;
}

/**
 * Problems kept up to `FILE_INDEX_MAX_PROBLEMS`, with a count of the rest, so an index with a
 * million bad entries costs a counter, not a million messages.
 */
class Problems {
  readonly kept: string[] = [];
  total = 0;

  add(problem: string): void {
    this.total++;
    if (this.kept.length < FILE_INDEX_MAX_PROBLEMS) this.kept.push(problem);
  }

  list(): string[] {
    const rest = this.total - this.kept.length;
    return rest > 0 ? [...this.kept, `and ${rest} more problem${rest === 1 ? "" : "s"}`] : this.kept;
  }
}

/** Adds the format's problems with a parsed index to `problems`; returns the index when there are none. */
function shapeOf(value: JsonValue, problems: Problems): FileIndex | undefined {
  if (!isObject(value)) {
    problems.add("the index is not a JSON object");
    return undefined;
  }
  const before = problems.total;
  for (const key of Object.keys(value))
    if (key !== "kind" && key !== "catalog" && key !== "files")
      problems.add(`the index has an unknown field ${key}`);
  if (value["kind"] !== FILE_INDEX_KIND) problems.add(`kind is not ${JSON.stringify(FILE_INDEX_KIND)}`);
  const catalog = value["catalog"];
  if (catalog !== undefined && typeof catalog !== "string") problems.add("catalog is not a string");
  const files = value["files"];
  if (!isObject(files)) {
    problems.add("files is not an object");
    return undefined;
  }
  const entries = Object.entries(files);
  for (const [path, e] of entries) for (const p of entryProblems(path, e)) problems.add(p);
  if (problems.total > before) return undefined;
  // A map with no prototype, as the parser made it: `files["toString"]` is then a listed path or
  // undefined, never an inherited function. On such an object, assigning `__proto__` defines an own
  // property too.
  const out = Object.create(null) as Record<string, FileIndexEntry>;
  for (const [path, e] of entries) {
    const { sha256, bytes, cid } = e as unknown as FileIndexEntry;
    out[path] = { sha256, bytes, cid };
  }
  return { kind: FILE_INDEX_KIND, ...(typeof catalog === "string" ? { catalog } : {}), files: out };
}

function capped(problems: string[]): string[] {
  if (problems.length <= FILE_INDEX_MAX_PROBLEMS) return problems;
  const rest = problems.length - FILE_INDEX_MAX_PROBLEMS;
  return [...problems.slice(0, FILE_INDEX_MAX_PROBLEMS), `and ${rest} more problem${rest === 1 ? "" : "s"}`];
}

const utf8 = new TextEncoder();

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Checks bytes that claim to be the file index a release's `rootCid` names, before anything reads
 * them. First the bytes against the root CID: a single-block CID by its multihash, and a dag-pb
 * SHA-256 root by rebuilding it from the bytes with `unixfsFileCidV1`'s import settings, which the
 * file index format uses for an index over 1 MiB. A gateway serves a dag-pb root's file as the
 * reassembled bytes, so those are the bytes to pass. Any other root CID is `unsupported`. Bytes
 * that do not give the CID are a `mismatch`, and neither is parsed.
 *
 * Then the format: UTF-8 I-JSON with no duplicate member name, in RFC 8785 form (written again
 * under RFC 8785 it gives the same bytes), with `kind`, an optional string `catalog` and a `files`
 * object and no other field. Each path follows `fileIndexPathProblem`. Each entry has exactly
 * `sha256` (64 lowercase hex digits), `bytes` (a non-negative safe integer) and `cid` (lowercase
 * base32 CIDv1 text that `parseCidV1` reads). An entry of at most 1 MiB has the raw CIDv1 of its
 * `sha256` as its `cid`. A break of any rule makes the result `invalid`.
 *
 * `index` is set only when the result is `verified`. A match shows that the bytes are the ones the
 * root CID addresses; it trusts the source of the root CID, normally the RPC endpoint that read the
 * release header.
 */
export function verifyFileIndex(bytes: Uint8Array, rootCid: Hex | Uint8Array): FileIndexResult {
  const size = bytes.length;
  const check = rootCheck(rootCid);
  if (check.kind === "unsupported")
    return { status: "unsupported", codec: check.codec, size, problems: [check.problem] };
  const base = { layout: check.kind, codec: check.codec, size };
  if (check.kind === "unixfs" && size > UNIXFS_MAX_FILE_BYTES)
    return {
      status: "unsupported",
      ...base,
      problems: [`${size} bytes is over the ${UNIXFS_MAX_FILE_BYTES} one dag-pb root of raw leaves holds`],
    };
  const mismatch = rootMismatch(check, bytes);
  if (mismatch) return { status: "mismatch", ...base, problems: [mismatch] };
  // A dag-cbor, dag-json or json root names a block that decodes under its codec; bytes that only
  // hash to its digest are not the index it describes.
  const undecoded =
    check.kind === "single-block" ? blockDecodeProblem(check.decoded.codec, bytes) : undefined;
  if (undecoded)
    return {
      status: "unsupported",
      ...base,
      problems: [
        `the bytes hash to the root CID's digest, but ${undecoded}, so the root CID does not address them as a ${check.codec} block`,
      ],
    };

  let value: JsonValue;
  try {
    value = parseStrictJson(decodeUtf8Strict(bytes));
  } catch (e) {
    return { status: "invalid", ...base, problems: [`the index is not I-JSON: ${(e as Error).message}`] };
  }
  const problems = new Problems();
  if (!sameBytes(utf8.encode(canonicalizeValue(value)), bytes))
    problems.add("the index is not in RFC 8785 form: written again under RFC 8785 it gives other bytes");
  const index = shapeOf(value, problems);
  if (problems.total > 0 || index === undefined)
    return { status: "invalid", ...base, problems: problems.list() };
  return { status: "verified", ...base, problems: [], index };
}

export interface FetchedFileIndex extends FileIndexResult {
  /** The URL whose bytes gave the result; undefined when none did. */
  url?: string | undefined;
  /** Every location tried, with the reason each failed. */
  attempts: FetchAttempt[];
}

/**
 * Fetches the file index a release names in `rootCid` and checks it with `verifyFileIndex`. Bytes
 * that do not give the root CID count as a failed attempt, and the next location is tried, so one
 * hostile gateway cannot block a later one that serves the index. A root CID the package cannot
 * check returns `unsupported` without fetching. When no location serves the index, the result is
 * `mismatch` if any location served other bytes; when every location failed to answer, it throws
 * with the attempts. Throws for an empty `rootCid`, which names no index.
 */
export async function fetchFileIndex(
  rootCid: Hex,
  o: Omit<FetchContentOptions, "accept"> = {},
): Promise<FetchedFileIndex> {
  if (hexToBytes(rootCid).length === 0)
    throw new Error("The release names no file index: its rootCid is empty.");
  const check = rootCheck(rootCid);
  if (check.kind === "unsupported")
    return { status: "unsupported", codec: check.codec, problems: [check.problem], attempts: [] };
  let accepted: FileIndexResult | undefined;
  try {
    const fetched = await fetchContent(
      { cid: rootCid },
      {
        ...o,
        accept: (bytes) => {
          const r = verifyFileIndex(bytes, rootCid);
          if (r.status === "mismatch") return r.problems[0];
          accepted = r;
          return undefined;
        },
      },
    );
    if (accepted === undefined) throw new Error("fetchFileIndex: no result for the accepted bytes");
    return { ...accepted, url: fetched.url, attempts: fetched.attempts };
  } catch (e) {
    const attempts = (e as { attempts?: FetchAttempt[] }).attempts;
    // A refused body is an attempt that answered 200 with an error; anything else is a failed fetch.
    const refused = attempts?.filter((a) => !a.ok && a.status === 200) ?? [];
    if (attempts === undefined || refused.length === 0) throw e;
    return {
      status: "mismatch",
      layout: check.kind,
      codec: check.codec,
      problems: capped(refused.map((a) => `${a.url}: ${a.error ?? "refused"}`)),
      attempts,
    };
  }
}
