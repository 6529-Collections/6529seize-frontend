import "next/dist/compiled/server-only";

import { redirect } from "next/navigation";

import { isChainId } from "@/helpers/chain-id.helpers";
import {
  withRouteSearchParams,
  type RouteSearchParams,
} from "@/helpers/navigation.helpers";
import { fetchWaveContext } from "./waves-page.shared";

/**
 * Redirects a wave subroute whose URL names the wave by its chain id to the
 * same subroute under the wave's own id, keeping the query string.
 *
 * The decisions routes load their wave on the client and only render once the
 * loaded wave's id equals the URL's, so a chain id would never render. Only a
 * chain id is looked up here: any other id keeps the client-only load with no
 * server request. A wave made on the chain uses its chain id as its own id and
 * stays where it is. When the wave cannot be loaded, the page renders as
 * before.
 */
export async function redirectChainWaveIdToCanonical({
  waveId,
  searchParams,
  buildPath,
}: {
  readonly waveId: string;
  readonly searchParams: RouteSearchParams;
  readonly buildPath: (canonicalWaveId: string) => string;
}): Promise<void> {
  if (!isChainId(waveId)) {
    return;
  }

  const { wave } = await fetchWaveContext(waveId);
  if (!wave || wave.id === waveId) {
    return;
  }

  redirect(withRouteSearchParams(buildPath(wave.id), searchParams));
}
