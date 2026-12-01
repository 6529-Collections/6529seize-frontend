// Copied from 6529-Collections/6529-provenance-app src/client.ts at commit 882ffcf48c29b939504b98b539a93047174541db.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { createPublicClient, http, type PublicClient } from "viem";
import { chainById } from "./config/chains";

/**
 * A read client with retries: the public Sepolia endpoint drops some requests under load.
 * CCIP-Read (EIP-3668) is off: the registry never uses it, and a reader must not fetch a URL that
 * a contract's revert names, which on a server would be a request to any host.
 */
export function makeClient(chainId: number, rpcUrl: string): PublicClient {
  const chain = chainById(chainId);
  return createPublicClient({
    chain,
    transport: http(rpcUrl, { retryCount: 4, retryDelay: 600, timeout: 60_000 }),
    batch: { multicall: false },
    ccipRead: false,
  }) as PublicClient;
}
