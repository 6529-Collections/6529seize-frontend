// Copied from 6529-Collections/6529-provenance-app src/fetchContent.ts at commit 09b2e54d6ac0e7c6aa9b5e7ada6d270d4af43a52.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import type { Hex } from "viem";
import {
  arweaveIdToString,
  cidCoversBytes,
  cidMatchesBytes,
  cidToString,
  decodeCidBytes,
  UNIXFS_MAX_FILE_BYTES,
  type DecodedCid,
} from "./cid";

/**
 * Tried in order. 6529's gateways come first: 6529 pins the content of its registries, each as a
 * single raw block, so the CID in the registry resolves there. Public gateways follow for content
 * pinned elsewhere. Every gateway is untrusted: the bytes are checked against the chain.
 */
export const DEFAULT_IPFS_GATEWAYS = [
  "https://media.6529.io",
  "https://ipfs.6529.io",
  "https://ipfs.io",
  "https://dweb.link",
];
export const DEFAULT_ARWEAVE_GATEWAYS = ["https://arweave.net"];

/**
 * The fetch functions refuse content larger than this by default, 32 MiB, so a hostile host cannot
 * exhaust memory. Pass `maxBytes` for a larger limit, up to `MAX_FETCH_BYTES`.
 */
export const MAX_CONTENT_BYTES = 32 * 1024 * 1024;

/**
 * The largest `maxBytes` the fetch functions take: 174 MiB, the largest file `recordFromFile` and
 * `unixfsFileCidV1` handle, so any record the package builds can be fetched and checked.
 */
export const MAX_FETCH_BYTES = UNIXFS_MAX_FILE_BYTES;

/** Throws a RangeError unless `maxBytes` is a whole number from 1 to `MAX_FETCH_BYTES`. */
export function checkMaxBytes(maxBytes: number): number {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_FETCH_BYTES)
    throw new RangeError(`maxBytes must be a whole number from 1 to ${MAX_FETCH_BYTES}, not ${maxBytes}.`);
  return maxBytes;
}

export interface FetchAttempt {
  url: string;
  ok: boolean;
  status?: number | undefined;
  error?: string | undefined;
}

export interface Fetched {
  bytes: Uint8Array;
  url: string;
  attempts: FetchAttempt[];
}

export async function fetchBytes(
  url: string,
  timeoutMs = 20000,
  maxBytes = MAX_CONTENT_BYTES,
): Promise<Uint8Array> {
  checkMaxBytes(maxBytes);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: "follow", credentials: "omit" });
    if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status}`);
    const declared = Number(res.headers.get("content-length") ?? "0");
    if (declared > maxBytes) throw new Error(`${declared} bytes is over the ${maxBytes}-byte limit`);
    if (!res.body) {
      const whole = new Uint8Array(await res.arrayBuffer());
      if (whole.length > maxBytes) throw new Error(`over the ${maxBytes}-byte limit`);
      return whole;
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(`over the ${maxBytes}-byte limit`);
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  } catch (e) {
    if ((e as Error).name === "AbortError")
      throw new Error(`no answer in ${timeoutMs / 1000} s`, { cause: e });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function ipfsUrls(cid: Hex, gateways: readonly string[]): string[] {
  const text = cidToString(cid);
  return gateways.map((g) => `${g.replace(/\/+$/, "")}/ipfs/${text}`);
}

export function arweaveUrls(id: Hex, gateways: readonly string[]): string[] {
  const text = arweaveIdToString(id);
  return gateways.map((g) => `${g.replace(/\/+$/, "")}/${text}`);
}

/**
 * Says why fetched bytes are not acceptable, or returns undefined. fetchFirst then goes on to the
 * next URL, so one broken or hostile host cannot block a later one that serves the right bytes.
 */
export type AcceptBytes = (bytes: Uint8Array, url: string) => string | undefined;

/**
 * Tries each URL in order and returns the first body that `accept` takes, or the first body when
 * there is no `accept`. Every failure is kept for display. A body over `maxBytes`
 * (`MAX_CONTENT_BYTES` by default) counts as a failure.
 */
export async function fetchFirst(
  urls: readonly string[],
  timeoutMs?: number,
  accept?: AcceptBytes,
  maxBytes = MAX_CONTENT_BYTES,
): Promise<Fetched> {
  checkMaxBytes(maxBytes);
  const attempts: FetchAttempt[] = [];
  for (const url of urls) {
    try {
      const bytes = await fetchBytes(url, timeoutMs, maxBytes);
      const problem = accept?.(bytes, url);
      if (problem) {
        attempts.push({ url, ok: false, status: 200, error: problem });
        continue;
      }
      attempts.push({ url, ok: true, status: 200 });
      return { bytes, url, attempts };
    } catch (e) {
      attempts.push({
        url,
        ok: false,
        status: e instanceof HttpError ? e.status : undefined,
        error: (e as Error).message,
      });
    }
  }
  throw Object.assign(new Error("No location returned the content."), { attempts });
}

export interface ContentSource {
  cid?: Hex | undefined;
  arweaveId?: Hex | undefined;
}

export interface FetchContentOptions {
  ipfsGateways?: readonly string[];
  arweaveGateways?: readonly string[];
  /** Last resort, for content that is not pinned: a URL from a locations file. */
  fallbackUrl?: string;
  timeoutMs?: number;
  /** Checks each body; a body it refuses counts as a failed attempt. */
  accept?: AcceptBytes;
  /**
   * The largest body to take, `MAX_CONTENT_BYTES` (32 MiB) by default and `MAX_FETCH_BYTES`
   * (174 MiB) at most. A larger value throws a RangeError before any fetch.
   */
  maxBytes?: number;
}

/**
 * For a CID whose block is the content bytes (`cidCoversBytes`: a single-block codec over SHA-256,
 * Keccak-256 or identity), a check that the bytes from an IPFS gateway are the ones the CID
 * addresses. Undefined for other CIDs, whose bytes need an IPFS node to check against the CID.
 */
export function cidAccept(cid: Hex): AcceptBytes | undefined {
  let decoded: DecodedCid;
  try {
    decoded = decodeCidBytes(cid);
  } catch {
    return undefined;
  }
  if (!cidCoversBytes(decoded)) return undefined;
  return (bytes) => (cidMatchesBytes(decoded, bytes) ? undefined : "the bytes do not match the CID");
}

/**
 * Fetches a version's content by its own locations: the CID through the IPFS gateways first, then
 * the Arweave ID, then a fallback URL. A deleted version has neither location in state, so only a
 * fallback URL can fetch it. For a CID `cidAccept` can check, a gateway's bytes that the CID does
 * not address count as a failed attempt and the next location is tried.
 */
export async function fetchContent(source: ContentSource, o: FetchContentOptions = {}): Promise<Fetched> {
  if (o.maxBytes !== undefined) checkMaxBytes(o.maxBytes);
  const urls: string[] = [];
  const ipfs = new Set<string>();
  if (source.cid && source.cid !== "0x") {
    for (const u of ipfsUrls(source.cid, o.ipfsGateways ?? DEFAULT_IPFS_GATEWAYS)) ipfs.add(u);
    urls.push(...ipfs);
  }
  if (source.arweaveId && !/^0x0*$/.test(source.arweaveId)) {
    urls.push(...arweaveUrls(source.arweaveId, o.arweaveGateways ?? DEFAULT_ARWEAVE_GATEWAYS));
  }
  if (o.fallbackUrl) urls.push(o.fallbackUrl);
  if (!urls.length)
    throw Object.assign(new Error("The version has no CID or Arweave ID, and no fallback URL was given."), {
      attempts: [],
    });
  const byCid = source.cid && source.cid !== "0x" ? cidAccept(source.cid) : undefined;
  return fetchFirst(
    urls,
    o.timeoutMs,
    (bytes, url) => (byCid && ipfs.has(url) ? byCid(bytes, url) : undefined) ?? o.accept?.(bytes, url),
    o.maxBytes,
  );
}
