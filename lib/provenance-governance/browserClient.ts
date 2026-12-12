import "client-only";

import {
  isSupportedChainId,
  publicRpc,
} from "@/lib/provenance-core/config/chains";

// Keep the copied package intact and its browser RPC client out of server code.
export { makeClient, readBlockNumber } from "@/lib/provenance-core/client";

/**
 * The package's public endpoint for a pinned registry's chain. Every pin is on a chain the package
 * lists; any other chain throws, so a registry is never read through another chain's endpoint.
 */
export function pinnedRpcUrl(chainId: number): string {
  if (!isSupportedChainId(chainId)) {
    throw new Error(`The toolkit names no endpoint for chain ${chainId}.`);
  }
  return publicRpc[chainId];
}
