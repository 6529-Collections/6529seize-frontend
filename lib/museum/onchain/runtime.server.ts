import "server-only";
import { createServerPublicClient } from "@/lib/ethereum/serverPublicClient";
import { cache } from "react";
import { publicEnv } from "@/config/env";
import { getMuseumOnchainFixtureRoot } from "@/config/museumPublicationEnv.server";
import { getMediaResolverSource } from "@/lib/media/decentralized-media";
import { loadFixtureSource } from "./fixture.server";
import { createCidFetcher } from "./ipfs";
import { buildOnchainMuseum, type OnchainMuseumSnapshot } from "./museum";
import {
  readRegistrySnapshot,
  registryFreeze,
  RegistryTrustError,
  type RegistryFreeze,
  type RegistrySnapshot,
} from "./registry";

const CURRENT_TTL_MS = 10 * 60 * 1000;
const FAILURE_TTL_MS = 30 * 1000;
/**
 * The longest one refresh may run before it counts as failed. A load sends
 * its RPC requests one after another: the block, the chain and code, the
 * head, the listing, then one Multicall per 60 subjects for their details.
 * It then fetches each subject's payload by CID, 24 at a time, and the
 * document texts and media manifests. One RPC request that spends all its
 * retries takes about 79 s (five 15 s attempts and 3.75 s of backoff), and
 * one CID that no gateway serves up to 48 s (8 s at the resolver and 5 s at
 * each of up to eight fallbacks). Three minutes leaves room for both on top
 * of an ordinary load. A `Retry-After` header can stretch viem's backoff
 * without limit, and this bound caps that too. A stuck refresh is retried by
 * the first request thirty seconds after it times out, well inside the
 * ten-minute TTL.
 */
const REFRESH_TIMEOUT_MS = 3 * 60 * 1000;
const REFRESH_TIMEOUT_CODE = "registry_refresh_timeout";

type OnchainMuseumLoadState =
  | { readonly status: "ready"; readonly snapshot: OnchainMuseumSnapshot }
  | { readonly status: "unavailable"; readonly errorCode: string };

interface CacheEntry {
  readonly at: number;
  readonly state: OnchainMuseumLoadState;
}

let cached: CacheEntry | undefined;
let lastReady: OnchainMuseumSnapshot | undefined;
let inFlight: Promise<OnchainMuseumLoadState> | undefined;

/**
 * Reads the registry, and reads it once more when the first read throws
 * `RegistryTrustError`: one wrong answer from the RPC, such as empty code,
 * is not enough to take the pages offline. The second read's error, of any
 * kind, is the one thrown.
 */
async function readRegistryTwiceOnTrustError(): Promise<RegistrySnapshot> {
  try {
    return await readRegistrySnapshot(createServerPublicClient);
  } catch (error) {
    if (!(error instanceof RegistryTrustError)) throw error;
  }
  return readRegistrySnapshot(createServerPublicClient);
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
    lastReady = snapshot;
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
    // Logged once per load, by code and duration only: an error's own message
    // can carry an RPC or gateway URL.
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
 * is served until its retry. A load whose two reads both find another
 * contract, owner or interface at the registry address drops the last
 * snapshot, so the pages show the Museum as unavailable.
 */
async function loadOnchainMuseum(): Promise<OnchainMuseumLoadState> {
  const now = Date.now();
  const ttl =
    cached?.state.status === "ready" ? CURRENT_TTL_MS : FAILURE_TTL_MS;
  if (cached !== undefined && now - cached.at <= ttl) {
    // A refresh that ran out of time gave no answer, so until its retry the
    // last snapshot is served, as it was while that refresh ran.
    const timedOut =
      cached.state.status === "unavailable" &&
      cached.state.errorCode === REFRESH_TIMEOUT_CODE;
    if (timedOut && lastReady !== undefined) {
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
