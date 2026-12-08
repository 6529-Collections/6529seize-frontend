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
/**
 * A load whose file index, or a presentation manifest the index lists, did
 * not verify, while the last snapshot's index did. Images come only from
 * that index and those manifests, so such a load would show the works
 * without them.
 */
const MEDIA_UNVERIFIED_CODE = "registry_media_unverified";
/**
 * How long the last snapshot whose index verified is kept over loads whose
 * media did not verify, counted from the last load whose index and every
 * listed manifest verified. Past this, such a load is served, so a file no
 * gateway serves cannot hold back new records for longer.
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
 * When the last load whose index and every listed manifest verified was
 * served, by `Date.now()`; undefined until one is. A load served with images
 * missing does not move it: keeping that load saves none of those images.
 */
let lastVerifiedAt: number | undefined;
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
 * The parts of a snapshot's media layer that did not verify, each by its
 * state and CID: the file index, or each presentation manifest it lists.
 * Empty when every part verified.
 */
function unverifiedMedia(snapshot: OnchainMuseumSnapshot): string[] {
  const { index, manifests, fileCids } = snapshot.media;
  if (index.state !== "verified") {
    return [
      `index ${index.state} (release ${index.releaseId ?? "none"}, ${index.cidText ?? "no CID"})`,
    ];
  }
  return manifests
    .filter((manifest) => manifest.state !== "verified")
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
    const unverified = unverifiedMedia(snapshot);
    if (unverified.length > 0 && lastReady?.media.index.state === "verified") {
      // A file a gateway did not serve this time would take images off the
      // pages: all of them for the index, a manifest's works' for a
      // manifest. So the last snapshot whose index verified is kept, for up
      // to an hour after the last load whose images all verified. Logged by
      // state and CID only: a gateway URL can carry a key.
      const detail = `${MEDIA_UNVERIFIED_CODE} after ${Date.now() - startedAt} ms: ${unverified.join("; ")}`;
      const withinHour =
        lastVerifiedAt !== undefined &&
        Date.now() - lastVerifiedAt <= KEEP_VERIFIED_MAX_MS;
      if (withinHour) {
        console.error(`[museum] registry snapshot refresh failed: ${detail}`);
        return { status: "unavailable", errorCode: MEDIA_UNVERIFIED_CODE };
      }
      console.error(
        `[museum] registry snapshot refresh served without verified media: ${detail}; no load in the last hour had all its images verified`
      );
    }
    lastReady = snapshot;
    if (unverified.length === 0) lastVerifiedAt = Date.now();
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
 * is served until its retry. So does a load whose file index or a listed
 * presentation manifest did not verify, while the last snapshot's index did,
 * within an hour of the last load whose images all verified.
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
