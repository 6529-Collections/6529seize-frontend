import { sha256, type Hex } from "viem";
import { base32Decode, base32Encode } from "@/lib/provenance-core/cid";

/**
 * The CIDs an identity's profile document and its images go by: CIDv1,
 * codec raw (0x55), sha2-256 (0x12, 32 bytes). Each names one raw block, so
 * one sha256 of the bytes checks them.
 *
 * The chain writes a document's CID as hex (`0x01551220…`); the document
 * names its images in text, lower-case base32 with the multibase prefix
 * `b` (`bafkrei…`). Both forms read to the same value here.
 */
export interface ContentCid {
  /** `b` and lower-case base32: the form a document writes. */
  readonly text: string;
  /** `0x01551220` and the digest: the form the chain writes. */
  readonly hex: Hex;
  /** The sha256 of the bytes the CID names. */
  readonly digest: Hex;
}

const RAW_SHA256_PREFIX = "0x01551220";
const CID_BYTES = 36;
/** 36 bytes are 58 base32 characters; the text has no padding. */
const CID_TEXT = /^b[a-z2-7]{58}$/;
const CID_HEX = /^0x01551220[0-9a-f]{64}$/;

const toHex = (bytes: Uint8Array): Hex =>
  `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;

const fromHex = (hex: Hex): Uint8Array => {
  const out = new Uint8Array((hex.length - 2) / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16);
  }
  return out;
};

const ofHex = (hex: Hex): ContentCid => ({
  text: `b${base32Encode(fromHex(hex))}`,
  hex,
  digest: `0x${hex.slice(RAW_SHA256_PREFIX.length)}`,
});

/**
 * A CID in the text form a document writes, or null for any other value: a
 * URL, another codec or hash, upper case, or a CID that isn't canonical.
 */
export function parseContentCid(
  value: string | null | undefined
): ContentCid | null {
  if (typeof value !== "string" || !CID_TEXT.test(value)) {
    return null;
  }
  let bytes: Uint8Array;
  try {
    bytes = base32Decode(value.slice(1));
  } catch {
    return null;
  }
  if (bytes.length !== CID_BYTES) {
    return null;
  }
  const hex = toHex(bytes);
  return CID_HEX.test(hex) ? ofHex(hex) : null;
}

/** A CID in the hex form the chain writes, or null for any other value. */
export function contentCidOfHex(
  value: string | null | undefined
): ContentCid | null {
  if (typeof value !== "string") {
    return null;
  }
  const hex = value.toLowerCase();
  return CID_HEX.test(hex) ? ofHex(hex as Hex) : null;
}

/** The CID of exactly these bytes, as one raw block. */
export function contentCidOf(bytes: Uint8Array): ContentCid {
  return ofHex(`${RAW_SHA256_PREFIX}${sha256(bytes).slice(2)}` as Hex);
}

/** Whether `bytes` are the bytes `cid` names. */
export function bytesMatchCid(bytes: Uint8Array, cid: ContentCid): boolean {
  return sha256(bytes) === cid.digest;
}
