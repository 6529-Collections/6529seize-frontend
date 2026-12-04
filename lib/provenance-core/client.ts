// Copied from 6529-Collections/6529-provenance-app src/client.ts at commit f1349a4383b699dbcc6237e5faedb69796044acf.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { createPublicClient, defineChain, http, type Address, type Chain, type PublicClient } from "viem";
import { chainById } from "./config/chains";

/**
 * The block the package's registry reads use when the caller gives no block number. `finalized`,
 * the default, is a block the chain's consensus has finalized, so a result read there cannot be
 * reorged away. `latest` is the newest block the endpoint knows: it shows a release minutes sooner,
 * and a reorg can still undo it. Publishing, governance and the simulations read `latest` whatever
 * this says, since a transaction is built on the newest state.
 */
export type ReadBlockTag = "finalized" | "latest";

/** The client property `readBlockTag` sets. */
const READ_BLOCK_TAG = "provenanceReadBlockTag";

/**
 * A viem client extension that sets the block the package's reads use when no block number is
 * given: `client.extend(readBlockTag("latest"))`. `makeClient` takes the same choice as its
 * `blockTag` option. A client without it reads `finalized`.
 */
export function readBlockTag(tag: ReadBlockTag): () => { [READ_BLOCK_TAG]: ReadBlockTag } {
  if (tag !== "finalized" && tag !== "latest")
    throw new RangeError(`The read block tag is "finalized" or "latest", not ${JSON.stringify(tag)}.`);
  return () => ({ [READ_BLOCK_TAG]: tag });
}

/** The block tag a client's reads use: `latest` when the client was given it, `finalized` otherwise. */
export function readBlockTagOf(client: PublicClient): ReadBlockTag {
  return (client as unknown as Record<string, unknown>)[READ_BLOCK_TAG] === "latest" ? "latest" : "finalized";
}

/**
 * The number of the block a read made now uses when the caller gives no block number: the
 * finalized block, or the latest one for a client set to `latest`. Pass it to several reads to read
 * them all at one block. Throws when the endpoint has no finalized block, as an endpoint that does
 * not know the `finalized` tag does; read with `blockTag: "latest"` there.
 */
export async function readBlockNumber(client: PublicClient): Promise<bigint> {
  if (readBlockTagOf(client) === "latest") return client.getBlockNumber({ cacheTime: 0 });
  let number: bigint | null;
  try {
    number = (await client.getBlock({ blockTag: "finalized" })).number;
  } catch (e) {
    throw new Error(
      `The RPC endpoint returned no finalized block: ${(e as Error).message}. Read at a block number, or with the block tag "latest".`,
      { cause: e },
    );
  }
  if (number === null) throw new Error("The RPC endpoint returned a finalized block without a number.");
  return number;
}

export interface MakeClientOptions {
  /** The block reads use when no block number is given; `finalized` by default (`ReadBlockTag`). */
  blockTag?: ReadBlockTag | undefined;
  /**
   * The address of a Multicall3 deployment, for a chain `supportedChains` does not list. Reads then
   * batch their calls through it. Without one, on such a chain, each read is its own `eth_call`.
   */
  multicall3?: Address | undefined;
}

/**
 * A read client with retries for a registry on any EVM chain: `chainId` and the URL of an RPC
 * endpoint on that chain. The public Sepolia endpoint drops some requests under load.
 *
 * A chain `supportedChains` lists gets viem's definition of it, with its Multicall3. Any other
 * chain ID gets a minimal definition with that ID, the given endpoint and the `multicall3` option.
 * The package checks the endpoint's chain only where a function takes `chainId`
 * (`checkRegistry`, `readOverview`), so pass it there.
 *
 * Reads with no block number use the finalized block, or the latest with `blockTag: "latest"`.
 * CCIP-Read (EIP-3668) is off: the registry never uses it, and a reader must not fetch a URL that
 * a contract's revert names, which on a server would be a request to any host.
 */
export function makeClient(chainId: number, rpcUrl: string, options: MakeClientOptions = {}): PublicClient {
  if (!Number.isSafeInteger(chainId) || chainId <= 0)
    throw new RangeError(`The chain ID is a positive whole number, not ${chainId}.`);
  const known = chainById(chainId);
  const chain: Chain =
    known === undefined
      ? defineChain({
          id: chainId,
          name: `EVM chain ${chainId}`,
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: { default: { http: [rpcUrl] } },
          ...(options.multicall3 ? { contracts: { multicall3: { address: options.multicall3 } } } : {}),
        })
      : options.multicall3
        ? { ...known, contracts: { ...known.contracts, multicall3: { address: options.multicall3 } } }
        : known;
  return createPublicClient({
    chain,
    transport: http(rpcUrl, { retryCount: 4, retryDelay: 600, timeout: 60_000 }),
    batch: { multicall: false },
    ccipRead: false,
  }).extend(readBlockTag(options.blockTag ?? "finalized")) as unknown as PublicClient;
}
