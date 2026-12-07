import { keccak256, sha256, type Hex } from "viem";
import {
  blockDecodeProblem,
  cidCoversBytes,
  cidMatchesBytes,
  decodeCidBytes,
  unixfsFileCidV1,
  UNIXFS_MAX_FILE_BYTES,
  type DecodedCid,
} from "@/lib/provenance-core/cid";
import {
  HASH_ALGORITHM_KECCAK256,
  HASH_ALGORITHM_SHA256,
  LF_NORMALIZED_LITERAL,
  RAW_BYTES_LF_LITERAL,
  RAW_BYTES_LITERAL,
  RFC8785_JCS_LITERAL,
} from "./constants";
import { canonicalizeJson, canonicalizeJsonBytes } from "./jcs";

export interface OnchainHashRef {
  readonly algorithm: number;
  readonly digest: Hex;
  readonly canonicalizationId: Hex;
}

/** What the chain says the bytes must be. */
interface OnchainContentExpectation {
  readonly contentHash: OnchainHashRef;
  /** The canonicalization's registered literal, read with `canonicalization(id)`. */
  readonly canonicalizationLiteral: string;
  /** The version's CID; `0x` when it has none. */
  readonly cid: Hex;
}

/**
 * Content to check. `json` is a parsed value to canonicalize, `text` is a
 * decoded document, and `bytes` are exactly what a byte host served.
 */
type OnchainContentInput =
  | { readonly kind: "json"; readonly value: unknown }
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "bytes"; readonly bytes: Uint8Array };

/**
 * `cid_unchecked`: the bytes hash to the digest in canonical form, but the
 * version's CID cannot be tied to them from the bytes alone, so where the CID
 * points is unknown. Like every status but `verified`, the record is not
 * shown.
 */
export type OnchainVerificationStatus =
  | "verified"
  | "digest_mismatch"
  | "cid_mismatch"
  | "cid_unchecked"
  | "not_canonical"
  | "unsupported";

interface OnchainVerificationResult {
  readonly status: OnchainVerificationStatus;
  readonly computedDigest: Hex | null;
  /** True or false for a CID checked against the bytes; null for none or one that cannot be checked. */
  readonly cidMatches: boolean | null;
}

const encoder = new TextEncoder();
const strictDecoder = new TextDecoder("utf-8", { fatal: true });

/** Multicodec codes: the dag-pb codec and the SHA2-256 multihash. */
const DAG_PB = 0x70;
const SHA2_256 = 0x12;

export function normalizeLineEndings(text: string): string {
  return text.replaceAll(/\r\n?/gu, "\n");
}

function hashBytes(algorithm: number, bytes: Uint8Array): Hex | null {
  if (algorithm === HASH_ALGORITHM_KECCAK256) return keccak256(bytes);
  if (algorithm === HASH_ALGORITHM_SHA256) return sha256(bytes);
  return null;
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function jcsBytes(input: OnchainContentInput): Uint8Array | "not_canonical" {
  if (input.kind === "json") return canonicalizeJsonBytes(input.value);
  try {
    const text =
      input.kind === "text" ? input.text : strictDecoder.decode(input.bytes);
    const canonical = encoder.encode(canonicalizeJson(JSON.parse(text)));
    const served = input.kind === "text" ? encoder.encode(text) : input.bytes;
    return bytesEqual(canonical, served) ? canonical : "not_canonical";
  } catch {
    return "not_canonical";
  }
}

function lfBytes(
  input: OnchainContentInput
): Uint8Array | "not_canonical" | "unsupported" {
  if (input.kind === "json") return "unsupported";
  if (input.kind === "text") {
    return encoder.encode(normalizeLineEndings(input.text));
  }
  try {
    const text = strictDecoder.decode(input.bytes);
    return normalizeLineEndings(text) === text ? input.bytes : "not_canonical";
  } catch {
    return "not_canonical";
  }
}

/**
 * The canonical bytes for a canonicalization, or a reason they cannot be
 * produced. Served bytes must already be canonical: a byte host that returns
 * a different encoding of the same JSON has not served the published record.
 */
function canonicalBytes(
  literal: string,
  input: OnchainContentInput
): Uint8Array | "not_canonical" | "unsupported" {
  if (literal === RFC8785_JCS_LITERAL) return jcsBytes(input);
  if (literal === LF_NORMALIZED_LITERAL || literal === RAW_BYTES_LF_LITERAL) {
    return lfBytes(input);
  }
  if (literal === RAW_BYTES_LITERAL) {
    if (input.kind === "bytes") return input.bytes;
    return input.kind === "text" ? encoder.encode(input.text) : "unsupported";
  }
  return "unsupported";
}

/**
 * Checks content against a version read from the registry: the digest under
 * the version's algorithm and canonicalization, then the version's CID as
 * `checkCid` reads it. Only `verified` content may be shown as the record:
 * its digest matches and its CID addresses the bytes, or it has no CID.
 */
export function verifyOnchainContent(
  expected: OnchainContentExpectation,
  input: OnchainContentInput
): OnchainVerificationResult {
  const bytes = canonicalBytes(expected.canonicalizationLiteral, input);
  if (bytes === "unsupported" || bytes === "not_canonical") {
    return { status: bytes, computedDigest: null, cidMatches: null };
  }
  const computedDigest = hashBytes(expected.contentHash.algorithm, bytes);
  if (computedDigest === null) {
    return { status: "unsupported", computedDigest: null, cidMatches: null };
  }
  if (
    computedDigest.toLowerCase() !== expected.contentHash.digest.toLowerCase()
  ) {
    return { status: "digest_mismatch", computedDigest, cidMatches: null };
  }
  const cid = checkCid(expected.cid, bytes);
  if (cid === "mismatch") {
    return { status: "cid_mismatch", computedDigest, cidMatches: false };
  }
  if (cid === "unchecked") {
    return { status: "cid_unchecked", computedDigest, cidMatches: null };
  }
  return {
    status: "verified",
    computedDigest,
    cidMatches: cid === "match" ? true : null,
  };
}

/**
 * What a version's CID says about the canonical bytes, as the toolkit's
 * `verifyBytes` (v0.7.0) checks it. `match`: the CID addresses them, as a
 * raw, dag-cbor, dag-json or json block over SHA-256, Keccak-256 or the
 * identity multihash that the bytes decode under, or as a dag-pb file that
 * CIDv1 with 1 MiB raw-leaf chunks rebuilds. `mismatch`: its multihash names
 * other bytes, or it is not a valid CID. `unchecked`: the bytes cannot tie
 * it, as for dag-pb from other import settings, another hash function or
 * codec, or bytes that do not decode under the codec. `absent`: the version
 * has no CID.
 */
type CidCheck = "match" | "mismatch" | "unchecked" | "absent";

export function checkCid(cid: Hex, bytes: Uint8Array): CidCheck {
  if (cid === "0x") return "absent";
  let decoded: DecodedCid;
  try {
    decoded = decodeCidBytes(cid);
  } catch {
    return "mismatch";
  }
  if (cidCoversBytes(decoded)) {
    if (!cidMatchesBytes(decoded, bytes)) return "mismatch";
    return blockDecodeProblem(decoded.codec, bytes) === undefined
      ? "match"
      : "unchecked";
  }
  if (
    decoded.version === 1 &&
    decoded.codec === DAG_PB &&
    decoded.hashCode === SHA2_256 &&
    bytes.length <= UNIXFS_MAX_FILE_BYTES
  ) {
    // Another chunker gives another CID for the same bytes, so a difference
    // leaves the CID unchecked, not wrong.
    return bytesEqual(unixfsFileCidV1(bytes), decoded.bytes)
      ? "match"
      : "unchecked";
  }
  return "unchecked";
}

export function keccakUtf8(text: string): Hex {
  return keccak256(encoder.encode(text));
}
