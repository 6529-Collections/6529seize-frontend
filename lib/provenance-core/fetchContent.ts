// Copied from 6529-Collections/6529-provenance-app src/fetchContent.ts at commit 1a749345783246e27b9795269459558f5f6ab036.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, type Hex } from "viem";
import {
  arweaveIdToString,
  blockDecodeProblem,
  cidCoversBytes,
  cidMatchesBytes,
  cidToString,
  decodeCidBytes,
  UNIXFS_MAX_FILE_BYTES,
  unixfsFileCidV1,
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
 * IPFS gateways from a comma-separated list, such as the examples' `IPFS_GATEWAYS` setting, in the
 * order given: each an http or https URL of a gateway, such as `http://127.0.0.1:8080` for a local
 * IPFS node. `ipfsUrls` adds `/ipfs/<CID>`, so a trailing `/ipfs` or `/ipfs/` is dropped. Returns
 * undefined for a missing or blank list, so the caller keeps `DEFAULT_IPFS_GATEWAYS`. Throws on an
 * entry that is not an http or https URL, or that has a user name, password, query or fragment.
 */
export function parseIpfsGateways(list: string | undefined): string[] | undefined {
  if (list === undefined || list.trim() === "") return undefined;
  return list.split(",").map((entry) => {
    const text = entry.trim();
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      throw new Error(`IPFS gateway ${JSON.stringify(text)} is not a URL.`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:")
      throw new Error(`IPFS gateway ${JSON.stringify(text)} is not an http or https URL.`);
    if (url.username || url.password || url.search || url.hash)
      throw new Error(
        `IPFS gateway ${JSON.stringify(text)} has a user name, password, query or fragment; give the gateway's URL alone.`,
      );
    return `${url.origin}${url.pathname.replace(/\/+$/, "").replace(/\/ipfs$/, "")}`;
  });
}

/**
 * The fetch functions refuse content larger than this by default, 32 MiB, so a hostile host cannot
 * make them hold more. Pass `maxBytes` for a larger limit, up to `MAX_FETCH_BYTES`. Checking a body
 * against a CID hashes it, and `acceptVerified` refuses a body whose digest does not match on its
 * hash, before anything parses it. `verifyBytes` canonicalizes the bytes it is given even when
 * their digest does not match, which for JSON costs many times their size in memory, so check
 * bodies from a host you do not trust with `acceptVerified` first.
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
  /**
   * True when the returned bytes were checked against the version's CID and it addresses them:
   * a single-block CID whose multihash names the bytes and whose codec decodes them, or a dag-pb
   * CID that `unixfsFileCidV1` rebuilds from them. False with no CID, or a CID the package cannot
   * check from bytes; `fetchFirst` always gives false. A caller's `accept` ran either way.
   */
  cidChecked: boolean;
}

/** The most redirects one fetch follows outside a browser, which follows redirects by its own limit. */
export const MAX_REDIRECTS = 5;

/**
 * Whether a fetch of `from` follows a redirect to `to`: the same scheme and port, and the same
 * host or one of its subdomains. A gateway such as arweave.net or dweb.link redirects to a
 * subdomain of its own host, which the same operator names; any other host, a private address or
 * a downgrade from https to http is refused, so a hostile location cannot turn a server's fetch
 * into a request to another host.
 */
export function redirectAllowed(from: string | URL, to: string | URL): boolean {
  const a = new URL(from);
  const b = new URL(to);
  return (
    a.protocol === b.protocol &&
    a.port === b.port &&
    b.username === "" &&
    b.password === "" &&
    (b.hostname === a.hostname || b.hostname.endsWith(`.${a.hostname}`))
  );
}

// Fetches `url`, following at most MAX_REDIRECTS redirects. Each Location resolves against the
// URL that answered with it, and every target is checked with `redirectAllowed` against `url`, the
// URL first asked for, never against the hop before it: a chain cannot walk from one subdomain to
// another. A browser hides a redirect's target from script ("opaqueredirect") and gives it no way
// to stop before one; there the fetch is made again with the browser following, by its own rules
// and limit, and only the final URL can be checked against the same rule. A browser that gives no
// final URL fails the fetch, since the host it ended on is unknown.
async function fetchFollowing(url: string, signal: AbortSignal): Promise<Response> {
  let current = url;
  for (let hop = 0; ; hop++) {
    const res = await fetch(current, { signal, redirect: "manual", credentials: "omit" });
    if (res.type === "opaqueredirect") {
      const followed = await fetch(current, { signal, redirect: "follow", credentials: "omit" });
      if (!followed.url || !redirectAllowed(url, followed.url)) {
        await followed.body?.cancel();
        throw new Error(
          followed.url
            ? `redirected to ${followed.url}, another host than ${new URL(url).host}`
            : `redirected to a URL the browser does not give, so the host it ended on is unknown`,
        );
      }
      return followed;
    }
    if (res.status < 300 || res.status > 399 || res.status === 304) return res;
    const location = res.headers.get("location");
    await res.body?.cancel();
    if (location === null) throw new HttpError(res.status, `HTTP ${res.status} without a Location`);
    const next = new URL(location, current).toString();
    if (!redirectAllowed(url, next))
      throw new Error(`redirected to ${next}, another host than ${new URL(url).host}`);
    if (hop >= MAX_REDIRECTS) throw new Error(`more than ${MAX_REDIRECTS} redirects`);
    current = next;
  }
}

/**
 * Fetches a URL's body, refusing one over `maxBytes` and stopping after `timeoutMs`. It sends no
 * credentials. Outside a browser it follows at most `MAX_REDIRECTS` redirects, each only to the same
 * scheme, port and host or a subdomain of it (`redirectAllowed`). A browser follows redirects by its
 * own rules and limit, and only the final URL is checked against that rule.
 */
export async function fetchBytes(
  url: string,
  timeoutMs = 20000,
  maxBytes = MAX_CONTENT_BYTES,
): Promise<Uint8Array> {
  checkMaxBytes(maxBytes);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFollowing(url, controller.signal);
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
 * (`MAX_CONTENT_BYTES` by default) counts as a failure. The result's `cidChecked` is false:
 * `fetchContent` checks bodies against a CID.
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
      return { bytes, url, attempts, cidChecked: false };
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
  /** Tried in order; `DEFAULT_IPFS_GATEWAYS` when left out. `parseIpfsGateways` reads a list. */
  ipfsGateways?: readonly string[] | undefined;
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

/** What a CID says about one body: refuse it, or take it, saying whether the CID checked it. */
type CidVerdict = { refuse: string } | { checked: boolean };

// The CID check fetchContent makes on every body, or undefined for a CID that checks no body.
function cidCheck(cid: Hex): ((bytes: Uint8Array) => CidVerdict) | undefined {
  let decoded: DecodedCid;
  try {
    decoded = decodeCidBytes(cid);
  } catch {
    return undefined;
  }
  if (cidCoversBytes(decoded))
    return (bytes) => {
      if (!cidMatchesBytes(decoded, bytes)) return { refuse: "the bytes do not match the CID" };
      // Bytes the multihash names but the codec cannot decode are what every location serves for
      // this CID; they are taken, unchecked, and verifyBytes reports the CID as not checkable.
      return { checked: blockDecodeProblem(decoded.codec, bytes) === undefined };
    };
  if (decoded.version === 1 && decoded.codec === 0x70 && decoded.hashCode === 0x12) {
    const root = bytesToHex(decoded.bytes);
    return (bytes) =>
      bytes.length <= UNIXFS_MAX_FILE_BYTES && bytesToHex(unixfsFileCidV1(bytes)) === root
        ? { checked: true }
        : {
            refuse:
              "the bytes do not rebuild the dag-pb CID with CIDv1, raw leaves, 1 MiB chunks and the balanced layout: they are other bytes, or the content was added with other import settings",
          };
  }
  return undefined;
}

/**
 * The check `fetchContent` makes on every body against a version's CID: undefined for bytes it
 * takes, or why it refuses them. A single-block CID (`cidCoversBytes`) refuses bytes its multihash
 * does not name. A dag-pb CID over SHA-256 refuses bytes that do not rebuild it with
 * `unixfsFileCidV1`'s import settings, as `fetchFileIndex` does: other bytes, or content added
 * with other settings. Undefined for any other CID, which the package cannot check from bytes.
 */
export function cidAccept(cid: Hex): AcceptBytes | undefined {
  const check = cidCheck(cid);
  if (check === undefined) return undefined;
  return (bytes) => {
    const v = check(bytes);
    return "refuse" in v ? v.refuse : undefined;
  };
}

/**
 * Fetches a version's content by its own locations: the CID through the IPFS gateways first, then
 * the Arweave ID, then a fallback URL. A deleted version has neither location in state, so only a
 * fallback URL can fetch it.
 *
 * Every body, from any location, is checked against the CID first (`cidAccept`). A body the CID
 * refuses counts as a failed attempt, and the next location is tried. Then `accept`, when given,
 * decides. `cidChecked` in the result says whether the CID checked the bytes returned; without a
 * CID, or with one the package cannot check, only `accept` checked them, and without `accept`
 * nothing did.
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
  const byCid = source.cid && source.cid !== "0x" ? cidCheck(source.cid) : undefined;
  let checked = false;
  const fetched = await fetchFirst(
    urls,
    o.timeoutMs,
    (bytes, url) => {
      const v = byCid?.(bytes) ?? { checked: false };
      if ("refuse" in v) return v.refuse;
      const problem = o.accept?.(bytes, url);
      if (problem === undefined) checked = v.checked;
      return problem;
    },
    o.maxBytes,
  );
  return { ...fetched, cidChecked: checked };
}
