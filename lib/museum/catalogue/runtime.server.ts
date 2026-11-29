import "server-only";
import { cache } from "react";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import { buildCatalogue } from "./build";
import { onchainMuseumView } from "./onchainView";
import type { Catalogue } from "./types";

type CatalogueLoadState =
  | { readonly status: "ready"; readonly catalogue: Catalogue }
  | { readonly status: "unavailable"; readonly errorCode: string };

const catalogues = new WeakMap<object, Catalogue>();

/**
 * The Museum's catalogue, computed from the verified snapshot the on-chain
 * loader holds (read at most once per ten minutes per server process).
 * Per-render memoized so a layout and its page share one catalogue.
 */
async function loadCatalogue(): Promise<CatalogueLoadState> {
  const state = await getOnchainMuseum();
  if (state.status !== "ready") {
    return { status: "unavailable", errorCode: state.errorCode };
  }
  let catalogue = catalogues.get(state.snapshot);
  if (catalogue === undefined) {
    catalogue = buildCatalogue(onchainMuseumView(state.snapshot));
    catalogues.set(state.snapshot, catalogue);
  }
  return { status: "ready", catalogue };
}

export const getCatalogue = cache(loadCatalogue);
