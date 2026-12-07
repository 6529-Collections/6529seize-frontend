import "server-only";
import { cache } from "react";
import { sha256 } from "viem";
import { publicEnv } from "@/config/env";
import {
  getDecentralizedMediaFetchUrls,
  getMediaResolverSource,
} from "@/lib/media/decentralized-media";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import {
  parseTokenSet,
  squiggleIndex,
  type SquiggleIndex,
  type SquiggleTokenSet,
} from "./tokenSet";

/**
 * The token set's path in the Museum's repository. Once a release's file
 * index lists it, the site reads the CID the index gives; until then it reads
 * the CID the Museum pinned, which names the same bytes.
 */
export const TOKEN_SET_PATH =
  "media/exhibitions/chromie-squiggle/chromie-squiggle-tokens.json";

/** The token set as the Museum pinned it on 6529's IPFS node. */
export const PINNED_TOKEN_SET = {
  cid: "bafybeiesgoyefjweyp4eqasgcrhdqb5eqpnjqztiqxm4ugqprnhcshyp5a",
  sha256: "b80c7b23e19a85bb279448eef15ccc2e9e1dd1a27460f67af54fe35fc598d1e6",
} as const;

const MAX_BYTES = 8 * 1024 * 1024;
const RESOLVER_TIMEOUT_MS = 15_000;
const FALLBACK_TIMEOUT_MS = 10_000;
const FAILURE_TTL_MS = 30_000;

export type TokenSetState =
  | {
      readonly status: "ready";
      readonly cid: string;
      readonly set: SquiggleTokenSet;
      readonly index: SquiggleIndex;
    }
  | { readonly status: "unavailable" };

/** Bytes of `cid` from 6529's resolver, then the public gateways, checked. */
async function fetchChecked(
  cid: string,
  expectedSha256: string
): Promise<Uint8Array | null> {
  const urls = getDecentralizedMediaFetchUrls(`ipfs://${cid}`, {
    resolverEndpoint: getMediaResolverSource(publicEnv.MEDIA_RESOLVER_ENDPOINT),
    includeExternalFallbacks: true,
  });
  for (const [position, url] of urls.entries()) {
    try {
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "follow",
        signal: AbortSignal.timeout(
          position === 0 ? RESOLVER_TIMEOUT_MS : FALLBACK_TIMEOUT_MS
        ),
      });
      if (!response.ok) continue;
      const declared = Number(response.headers.get("content-length") ?? "0");
      if (declared > MAX_BYTES) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > MAX_BYTES) continue;
      if (sha256(bytes).slice(2) === expectedSha256) return bytes;
    } catch {
      // The next gateway is asked.
    }
  }
  return null;
}

/** Where to read the token set: the newest release's index, else the pin. */
async function tokenSetSource(): Promise<{ cid: string; sha256: string }> {
  try {
    const state = await getCatalogue();
    if (state.status === "ready") {
      const { fileCids, fileSha256 } = state.catalogue.view.snapshot.media;
      const cid = fileCids[TOKEN_SET_PATH];
      const digest = fileSha256[TOKEN_SET_PATH];
      if (cid !== undefined && digest !== undefined) {
        return { cid, sha256: digest };
      }
    }
  } catch {
    // The pinned copy serves.
  }
  return { cid: PINNED_TOKEN_SET.cid, sha256: PINNED_TOKEN_SET.sha256 };
}

let ready: Extract<TokenSetState, { status: "ready" }> | undefined;
let failedAt = 0;
let inFlight: Promise<TokenSetState> | undefined;

async function loadFresh(): Promise<TokenSetState> {
  const source = await tokenSetSource();
  const bytes = await fetchChecked(source.cid, source.sha256);
  if (bytes === null) return { status: "unavailable" };
  const set = parseTokenSet(JSON.parse(new TextDecoder().decode(bytes)));
  return {
    status: "ready",
    cid: source.cid,
    set,
    index: squiggleIndex(set, source.cid),
  };
}

/**
 * The token set, read once per server process: its bytes never change for a
 * CID. A failed read is retried after thirty seconds.
 */
async function loadTokenSet(): Promise<TokenSetState> {
  if (ready !== undefined) return ready;
  if (Date.now() - failedAt < FAILURE_TTL_MS) return { status: "unavailable" };
  inFlight ??= loadFresh()
    .catch((): TokenSetState => ({ status: "unavailable" }))
    .then((state) => {
      if (state.status === "ready") ready = state;
      else failedAt = Date.now();
      return state;
    })
    .finally(() => {
      inFlight = undefined;
    });
  return inFlight;
}

export const getSquiggleTokenSet = cache(loadTokenSet);
