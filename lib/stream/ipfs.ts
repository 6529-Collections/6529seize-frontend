import { hexToBytes, sha256, type Hex } from "viem";

import { publicEnv } from "@/config/env";

/**
 * IPFS addresses of 6529 Stream files.
 *
 * The contracts take an IPFS address in one form only (6529-stream,
 * `WorkDelivery._checkUri`): `ipfs://` and a base32 CIDv1 under one fixed
 * import profile (sha2-256, raw leaves, 262,144-byte chunks). A file of at
 * most one chunk is a single raw block, so its address follows from its
 * SHA-256 alone; a larger file's address is the root of a tree and cannot be
 * told from the hash.
 */

/** The largest file that is one IPFS block under the fixed profile. */
export const IPFS_BLOCK_BYTES = 262_144;

/** The one spelling `WorkDelivery.addLocator` accepts: 59 base32 characters, the last with zero padding bits. */
const STREAM_IPFS_URI = /^ipfs:\/\/baf(?:kr|yb)ei[a-h][a-z2-7]{50}[aeimquy4]$/;

export function isStreamIpfsUri(uri: string): boolean {
  return STREAM_IPFS_URI.test(uri);
}

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

/** RFC 4648 base32, lower case, without padding (multibase `b`). */
function base32(bytes: Uint8Array): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += BASE32[(buffer << (5 - bits)) & 31];
  return out;
}

/**
 * The address of a file of at most `IPFS_BLOCK_BYTES`, from its SHA-256: a
 * CIDv1 (0x01) of a raw block (0x55) with a sha2-256 multihash (0x12, 32
 * bytes). Only true of a file that fits one block.
 */
export function singleBlockIpfsUri(sha256Hash: Hex): string {
  const digest = hexToBytes(sha256Hash);
  if (digest.length !== 32) throw new Error("a SHA-256 is 32 bytes");
  return `ipfs://b${base32(Uint8Array.from([0x01, 0x55, 0x12, 0x20, ...digest]))}`;
}

/**
 * The gateways a page reads IPFS files through: the site's own gateway, then
 * its media resolver. Both are 6529's, so no other party sees who looks at a
 * work, and what they answer is checked against the file's hash before use.
 */
export function ipfsGateways(): string[] {
  const origins: string[] = [];
  for (const value of [publicEnv.IPFS_GATEWAY_ENDPOINT, publicEnv.MEDIA_RESOLVER_ENDPOINT]) {
    const trimmed = value.trim();
    if (!trimmed.startsWith("https://")) continue;
    // The setting is the gateway's origin; some environments write it with its /ipfs path.
    const origin = trimmed.replace(/\/+$/, "").replace(/\/ipfs$/, "");
    if (!origins.includes(origin)) origins.push(origin);
  }
  return origins;
}

/**
 * How long one gateway gets to send a file of up to `maxBytes`. A gateway
 * asked for a file it does not have can search for it for a minute or more.
 */
export function ipfsReadTimeoutMs(maxBytes: number): number {
  return maxBytes <= IPFS_BLOCK_BYTES ? 30_000 : 120_000;
}

/**
 * Pin and manifest lengths refer to decoded bytes. Count those even for
 * compressed transfers or missing Content-Length. Stop on the first overrun.
 */
async function readCapped(
  url: string,
  maxBytes: number,
  signal: AbortSignal | undefined,
  fetcher: typeof fetch
): Promise<Uint8Array | "missing" | "wrongSize"> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, ipfsReadTimeoutMs(maxBytes));
  try {
    const response = await fetcher(url, { signal: controller.signal, redirect: "follow", credentials: "omit" });
    if (response.status !== 200 || response.headers.has("content-range") || !response.body) {
      abort();
      return "missing";
    }
    const reader = response.body.getReader();
    try {
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.byteLength > maxBytes - size) {
          abort();
          void reader.cancel().catch(() => undefined);
          return "wrongSize";
        }
        if (value.byteLength > 0) chunks.push(value);
        size += value.byteLength;
      }
      if (size !== maxBytes) return "wrongSize";
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return bytes;
    } finally {
      reader.releaseLock();
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export type IpfsRead =
  | { readonly ok: true; readonly bytes: Uint8Array }
  /** `mismatch`: a gateway answered other bytes than the hash names. `unreachable`: none answered with the file. */
  | { readonly ok: false; readonly reason: "mismatch" | "unreachable" };

/**
 * Reads a file from IPFS and returns it only if its SHA-256 is the one given.
 * Each gateway is tried in turn; one that answers other bytes (or a different byte count
 * from `maxBytes`, the file's size) is skipped and counted as a mismatch. For
 * a file the content store does not know yet (the SDK's `fetchFile` checks a
 * registered one against its manifest).
 */
export async function fetchVerifiedIpfsFile(args: {
  readonly uri: string;
  readonly sha256: Hex;
  readonly maxBytes: number;
  readonly signal?: AbortSignal | undefined;
  readonly fetch?: typeof fetch | undefined;
}): Promise<IpfsRead> {
  if (!Number.isSafeInteger(args.maxBytes) || args.maxBytes <= 0 || !isStreamIpfsUri(args.uri)) return { ok: false, reason: "unreachable" };
  const cid = args.uri.slice("ipfs://".length);
  const fetcher = args.fetch ?? fetch;
  let mismatch = false;
  for (const gateway of ipfsGateways()) {
    let bytes: Awaited<ReturnType<typeof readCapped>>;
    try {
      bytes = await readCapped(`${gateway}/ipfs/${cid}`, args.maxBytes, args.signal, fetcher);
    } catch (error) {
      if (args.signal?.aborted) throw error;
      continue;
    }
    if (bytes === "missing") continue;
    if (bytes !== "wrongSize" && sha256(bytes) === args.sha256.toLowerCase()) return { ok: true, bytes };
    mismatch = true;
  }
  return { ok: false, reason: mismatch ? "mismatch" : "unreachable" };
}
