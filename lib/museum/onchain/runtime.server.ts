import "server-only";
import {
  createServerPublicClient,
  type FirstRpcUrlState,
} from "@/lib/ethereum/serverPublicClient";
import { cache } from "react";
import { publicEnv } from "@/config/env";
import { getMuseumOnchainFixtureRoot } from "@/config/museumPublicationEnv.server";
import { getMediaResolverSource } from "@/lib/media/decentralized-media";
import { loadFixtureSource } from "./fixture.server";
import { createCidFetcher } from "./ipfs";
import { ONCHAIN_MUSEUM_NETWORK } from "./constants";
import { buildOnchainMuseum, type OnchainMuseumSnapshot } from "./museum";
import {
  readRegistrySnapshot,
  registryFreeze,
  RegistryTrustError,
  type RegistryClientFactory,
  type RegistryFreeze,
  type RegistrySnapshot,
} from "./registry";

const CURRENT_TTL_MS = 10 * 60 * 1000;
const FAILURE_TTL_MS = 30 * 1000;
/**
 * The longest one refresh may run before it counts as failed. A load first
 * gives 6529's RPC up to 5 s to give its finalized block (see
 * `registryClientForLoad`). It then sends its RPC requests one after
 * another: the block, the chain and code, the head, the listing, then one
 * Multicall per 60 subjects for their details.
 * While a release is open, it walks subjects back to the sealed releases:
 * one round per version walked back, for every subject at once, and
 * usually one round in all.
 * It then fetches each subject's payload by CID, 24 at a time, and the
 * document texts and media manifests. One RPC request that spends all its
 * retries takes about 79 s (five 15 s attempts and 3.75 s of backoff), and
 * one CID that no gateway serves up to 48 s (8 s at the resolver and 5 s at
 * each of up to eight fallbacks). Three minutes leaves room for both on top
 * of an ordinary load. A `Retry-After` header can stretch viem's backoff
 * without limit, and viem's timeout covers a request only until its response
 * headers, so a body that stalls has no limit of its own: this bound caps
 * both. A stuck refresh is retried by the first request thirty seconds after
 * it times out, well inside the ten-minute TTL.
 */
const REFRESH_TIMEOUT_MS = 3 * 60 * 1000;
const REFRESH_TIMEOUT_CODE = "registry_refresh_timeout";
/**
 * A load whose file index did not verify, while the last snapshot's did, or
 * whose presentation manifest at a path the last snapshot verified did not.
 * Images come only from that index and those manifests, so such a load would
 * show works that had images without them.
 */
const MEDIA_UNVERIFIED_CODE = "registry_media_unverified";
/**
 * The most counted refusal time a run of refusals for media may reach. Past
 * this, such a load is served, so a file no gateway serves cannot hold back
 * new records for longer, however often requests come.
 */
const KEEP_VERIFIED_MAX_MS = 60 * 60 * 1000;
/** Failed loads after which the last snapshot is served until the retry. */
const KEEP_LAST_CODES: ReadonlySet<string> = new Set([
  REFRESH_TIMEOUT_CODE,
  MEDIA_UNVERIFIED_CODE,
]);

type OnchainMuseumLoadState =
  | { readonly status: "ready"; readonly snapshot: OnchainMuseumSnapshot }
  | { readonly status: "unavailable"; readonly errorCode: string };

interface CacheEntry {
  readonly at: number;
  readonly state: OnchainMuseumLoadState;
}

let cached: CacheEntry | undefined;
let lastReady: OnchainMuseumSnapshot | undefined;
/**
 * The current run of refusals for media: its counted refusal time, and when
 * its last refusal came, by `Date.now()`. Each refusal adds the time since
 * the one before, but at most `CURRENT_TTL_MS`, so a quiet spell counts ten
 * minutes at most; the first refusal of a run adds nothing. A served load
 * ends the run. A trust error that drops the last snapshot ends it too: no
 * load is refused without a last snapshot, and the next one is served.
 */
let refusedFor = 0;
let lastRefusedAt: number | undefined;
let inFlight: Promise<OnchainMuseumLoadState> | undefined;

/** How long 6529's RPC has to give its finalized block before a load reads past it. */
const SERVER_RPC_PROBE_TIMEOUT_MS = 5_000;

/**
 * The server's registry reader for one load while 6529's RPC answers: that RPC
 * first, and the public endpoint the browser reads when a request to it fails.
 * Once a request to 6529's RPC fails or times out, the rest of the load, the
 * second read after a trust error included, reads through the public endpoint
 * alone, so an RPC that hangs during a load costs one timeout, not one on every
 * request. The next load asks 6529's RPC again.
 */
function serverRegistryClientForLoad(): RegistryClientFactory {
  const serverRpc: FirstRpcUrlState = { failed: false };
  return (options) =>
    createServerPublicClient({
      ...options,
      rpcUrl: ONCHAIN_MUSEUM_NETWORK.serverRpcUrl,
      fallbackRpcUrls: [options.rpcUrl],
      firstRpcUrlState: serverRpc,
    });
}

/** The public endpoint alone, for a load that 6529's RPC did not answer. */
const publicRegistryClient: RegistryClientFactory = (options) =>
  createServerPublicClient(options);

/**
 * Picks the reader for one load. viem's fallback asks the first endpoint again
 * on every request, so an RPC that hangs would cost a timeout per request, and
 * a load makes too many requests to finish within `REFRESH_TIMEOUT_MS`. 6529's
 * RPC must give its finalized block within five seconds, or the load reads
 * through the public endpoint alone. Every answer gets the same checks of
 * chain, code, interfaces and owner, whichever endpoint gave it.
 */
async function registryClientForLoad(): Promise<RegistryClientFactory> {
  let timer: NodeJS.Timeout | undefined;
  // viem's timeout covers a request only until its response headers, so the
  // probe also races its own timer: a body that stalls cannot hold the load.
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error("server_rpc_probe_timeout"));
    }, SERVER_RPC_PROBE_TIMEOUT_MS);
    timer.unref();
  });
  try {
    await Promise.race([
      createServerPublicClient({
        chain: ONCHAIN_MUSEUM_NETWORK.chain,
        rpcUrl: ONCHAIN_MUSEUM_NETWORK.serverRpcUrl,
        timeoutMs: SERVER_RPC_PROBE_TIMEOUT_MS,
        retryCount: 0,
      }).getBlock({ blockTag: "finalized" }),
      limit,
    ]);
    return serverRegistryClientForLoad();
  } catch {
    // Logged without the error, whose message can carry the RPC URL.
    console.error(
      "[museum] 6529 RPC did not give its finalized block; reading through the public endpoint"
    );
    return publicRegistryClient;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads the registry, and reads it once more when the first read throws
 * `RegistryTrustError`: one wrong answer from the RPC, such as empty code,
 * is not enough to take the pages offline. The second read's error, of any
 * kind, is the one thrown. Both reads go through the reader the load picked.
 */
async function readRegistryTwiceOnTrustError(): Promise<RegistrySnapshot> {
  const registryClient = await registryClientForLoad();
  try {
    return await readRegistrySnapshot(registryClient);
  } catch (error) {
    if (!(error instanceof RegistryTrustError)) throw error;
  }
  return readRegistrySnapshot(registryClient);
}

/** Reads and builds one snapshot. It changes no module state. */
async function loadSnapshot(startedAt: number): Promise<OnchainMuseumSnapshot> {
  const networkFetcher = createCidFetcher(
    getMediaResolverSource(publicEnv.MEDIA_RESOLVER_ENDPOINT)
  );
  const fixtureRoot = getMuseumOnchainFixtureRoot();
  return fixtureRoot === null
    ? buildOnchainMuseum(
        await readRegistryTwiceOnTrustError(),
        networkFetcher,
        startedAt
      )
    : loadFixtureSource(fixtureRoot, networkFetcher).then(
        ({ registry, fetchCid }) =>
          buildOnchainMuseum(registry, fetchCid, startedAt, "fixture")
      );
}

/**
 * The parts of the last snapshot's media layer that verified and that a new
 * load did not verify, each by its state and CID: the file index, or each
 * presentation manifest the new index lists at a path the last snapshot
 * verified. Empty when the new load lost none. A failure the last snapshot
 * had too loses nothing, nor does a manifest it did not list.
 */
function mediaLost(
  next: OnchainMuseumSnapshot,
  last: OnchainMuseumSnapshot
): string[] {
  if (last.media.index.state !== "verified") return [];
  const { index, manifests, fileCids } = next.media;
  if (index.state !== "verified") {
    return [
      `index ${index.state} (release ${index.releaseId ?? "none"}, ${index.cidText ?? "no CID"})`,
    ];
  }
  const verified = new Set(
    last.media.manifests
      .filter((manifest) => manifest.state === "verified")
      .map((manifest) => manifest.path)
  );
  return manifests
    .filter(
      (manifest) => manifest.state !== "verified" && verified.has(manifest.path)
    )
    .map(
      (manifest) =>
        `manifest ${manifest.state} (${fileCids[manifest.path] ?? "no CID"})`
    );
}

/**
 * One load, bounded by `REFRESH_TIMEOUT_MS`. Neither the RPC client nor the
 * CID fetcher takes an abort signal, so a load past the limit runs on, but
 * only the race's winner is stored: a late answer goes to a race already
 * decided, and cannot replace a newer snapshot or `lastReady`.
 */
async function loadFresh(): Promise<OnchainMuseumLoadState> {
  const startedAt = Date.now();
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(REFRESH_TIMEOUT_CODE));
    }, REFRESH_TIMEOUT_MS);
    // This module runs only in Node, whose timers have `unref`: the limit
    // alone does not keep the process running.
    timer.unref();
  });
  try {
    const snapshot = await Promise.race([loadSnapshot(startedAt), limit]);
    const lost = lastReady === undefined ? [] : mediaLost(snapshot, lastReady);
    if (lost.length > 0) {
      // A file a gateway did not serve this time would take images off the
      // pages: all of them for the index, a manifest's works' for a
      // manifest. So the last snapshot is kept while loads are refused, for
      // up to an hour of counted refusal time. Logged by state and CID only:
      // a gateway URL can carry a key.
      const detail = `${MEDIA_UNVERIFIED_CODE} after ${Date.now() - startedAt} ms: ${lost.join("; ")}`;
      const refusedAt = Date.now();
      if (lastRefusedAt !== undefined) {
        // A clock that stepped back during the load gives a negative gap,
        // which counts nothing, so counted time never goes down in a run.
        const gap = Math.max(0, refusedAt - lastRefusedAt);
        refusedFor += Math.min(gap, CURRENT_TTL_MS);
      }
      lastRefusedAt = refusedAt;
      if (refusedFor <= KEEP_VERIFIED_MAX_MS) {
        console.error(`[museum] registry snapshot refresh failed: ${detail}`);
        return { status: "unavailable", errorCode: MEDIA_UNVERIFIED_CODE };
      }
      console.error(
        `[museum] registry snapshot refresh served without verified media: ${detail}; loads were refused for over an hour of counted refusal time`
      );
    }
    lastReady = snapshot;
    refusedFor = 0;
    lastRefusedAt = undefined;
    return { status: "ready", snapshot };
  } catch (error) {
    // Two reads in a row found that the address does not hold the registry
    // the Museum names, so the last snapshot read from it is not served
    // again either. Any other failure keeps it.
    if (error instanceof RegistryTrustError) lastReady = undefined;
    const message = error instanceof Error ? error.message : "unknown";
    const errorCode = message.startsWith("registry_")
      ? (message.split(/\s/u)[0] ?? "registry_unavailable")
      : "registry_unavailable";
    // One line per failed load, by code and duration only: an error's own
    // message can carry an RPC or gateway URL. A load whose probe failed has
    // logged that on a line of its own as well.
    console.error(
      `[museum] registry snapshot refresh failed: ${errorCode} after ${Date.now() - startedAt} ms`
    );
    return { status: "unavailable", errorCode };
  } finally {
    clearTimeout(timer);
  }
}

function refresh(): Promise<OnchainMuseumLoadState> {
  inFlight ??= loadFresh()
    .then((state) => {
      cached = { at: Date.now(), state };
      return state;
    })
    .finally(() => {
      inFlight = undefined;
    });
  return inFlight;
}

/**
 * The verified Museum, read once per ten minutes per server process instead
 * of once per visitor. After expiry the last verified snapshot is served while
 * one refresh runs; a failed load is retried after thirty seconds. A refresh
 * still running after three minutes counts as failed, and the last snapshot
 * is served until its retry. So does a load that did not verify a part of
 * its media the last snapshot verified (the file index, or a presentation
 * manifest at the same path), for up to an hour of counted refusal time, in
 * which each quiet gap between refusals counts ten minutes at most.
 * A load whose two reads both find another contract, owner or interface at
 * the registry address drops the last snapshot, so the pages show the
 * Museum as unavailable.
 */
async function loadOnchainMuseum(): Promise<OnchainMuseumLoadState> {
  const now = Date.now();
  const ttl =
    cached?.state.status === "ready" ? CURRENT_TTL_MS : FAILURE_TTL_MS;
  if (cached !== undefined && now - cached.at <= ttl) {
    // A refresh that ran out of time gave no answer, and one whose media did
    // not verify gave a worse one, so until the retry the last snapshot is
    // served, as it was while that refresh ran.
    const keepLast =
      cached.state.status === "unavailable" &&
      KEEP_LAST_CODES.has(cached.state.errorCode);
    if (keepLast && lastReady !== undefined) {
      return { status: "ready", snapshot: lastReady };
    }
    return cached.state;
  }
  if (lastReady !== undefined) {
    void refresh().catch(() => undefined);
    return { status: "ready", snapshot: lastReady };
  }
  return refresh();
}

/** Per-render memoized so a layout and page share one snapshot. */
export const getOnchainMuseum = cache(loadOnchainMuseum);

/**
 * The registry's freeze and the successor it names, from the same snapshot;
 * null while the registry is open or no snapshot is ready.
 */
export async function getRegistryFreeze(): Promise<RegistryFreeze | null> {
  const state = await getOnchainMuseum();
  return state.status === "ready"
    ? registryFreeze(state.snapshot.registry.checks)
    : null;
}
