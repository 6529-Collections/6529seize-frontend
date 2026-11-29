import "server-only";
import { cache } from "react";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import { buildCatalogue } from "./build";
import { onchainMuseumView } from "./onchainView";
import type { Catalogue } from "./types";

type CatalogueLoadState =
  | { readonly status: "ready"; readonly catalogue: Catalogue }
  | { readonly status: "unavailable"; readonly errorCode: string };

/** Each snapshot's catalogue, or its build failure, computed once. */
const catalogues = new WeakMap<object, CatalogueLoadState>();

/**
 * The Museum's catalogue, computed from the verified snapshot the on-chain
 * loader holds (read at most once per ten minutes per server process).
 * Per-render memoized so a layout and its page share one catalogue. A record
 * that makes the build throw leaves the Museum unavailable until the next
 * snapshot, like a failed load, instead of rebuilding on every request.
 */
async function loadCatalogue(): Promise<CatalogueLoadState> {
  const state = await getOnchainMuseum();
  if (state.status !== "ready") {
    return { status: "unavailable", errorCode: state.errorCode };
  }
  let built = catalogues.get(state.snapshot);
  if (built === undefined) {
    try {
      built = {
        status: "ready",
        catalogue: buildCatalogue(onchainMuseumView(state.snapshot)),
      };
    } catch (error) {
      // Logged once per snapshot: the failure is cached with it below. Only
      // the error's own name and message, which hold no request data.
      const detail =
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : "unknown error";
      console.error(`[museum] catalogue build failed: ${detail}`);
      built = { status: "unavailable", errorCode: "catalogue_build_failed" };
    }
    catalogues.set(state.snapshot, built);
  }
  return built;
}

export const getCatalogue = cache(loadCatalogue);
