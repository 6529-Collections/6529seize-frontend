import "client-only";
import { createClient, http, type Client, type PublicClient } from "viem";
import {
  call,
  getBlock,
  getBlockNumber,
  getChainId,
  getGasPrice,
  getLogs,
  getTransaction,
  getTransactionCount,
  getTransactionReceipt,
  readContract,
  simulateContract,
} from "viem/actions";
import type { waitForTransactionReceipt as WaitForReceipt } from "viem/actions";
import { sepolia } from "viem/chains";

import { registerStreamClients } from "./clientSource";
import { ReplacementPending } from "./replacementPending";

/**
 * The browser reads 6529 Stream state only through the site's own server:
 * /api/stream/rpc forwards read methods to the server's Sepolia RPC
 * (STREAM_RPC_URL), with its retries and a receipt cache, so no page calls a
 * public RPC directly. Contract reads issued within 50 ms of each other (every
 * card on a page) go out as one Multicall3 eth_call. When the server does not
 * answer, the call is retried after pauses of 1 s, 2 s and 4 s.
 */
const RPC_TIMEOUT_MS = 20_000;
const STREAM_RPC_PATH = "/api/stream/rpc";
const transport = () => http(STREAM_RPC_PATH, { retryCount: 3, retryDelay: 1_000, timeout: RPC_TIMEOUT_MS });

type WaitArgs = Parameters<typeof WaitForReceipt>[1];

// viem can identify the replacement in a block before its receipt is
// readable. In that case onReplaced never runs. Preserve the two hashes
// within this one wait without issuing additional calls or changing the client.
function waitClient(client: Client, hash: WaitArgs["hash"]) {
  let original: ReplacementPending["original"] | undefined;
  return {
    ...client,
    getTransaction: async (args: Parameters<typeof getTransaction>[1]) => {
      const tx = await getTransaction(client, args);
      // Only keep the public transaction requested by this wait.
      if (args.hash === hash && tx.hash === hash) original = tx;
      return tx;
    },
    getTransactionReceipt: async (args: Parameters<typeof getTransactionReceipt>[1]) => {
      try {
        return await getTransactionReceipt(client, args);
      } catch (error) {
        if (original && args.hash !== hash) throw new ReplacementPending(original, args.hash);
        throw error;
      }
    },
  };
}

/**
 * Only the public actions the Stream pages call. viem's full publicActions
 * (createPublicClient) would keep every public action (ENS, filters, proofs,
 * simulateCalls and the rest) in modules the site root shares with these
 * pages, which grows every page's first-load JavaScript.
 */
function streamActions(client: Client) {
  return {
    call: (args: Parameters<typeof call>[1]) => call(client, args),
    getBlock: (args?: Parameters<typeof getBlock>[1]) => getBlock(client, args),
    getBlockNumber: (args?: Parameters<typeof getBlockNumber>[1]) => getBlockNumber(client, args),
    getChainId: () => getChainId(client),
    getGasPrice: () => getGasPrice(client),
    getLogs: (args?: Parameters<typeof getLogs>[1]) => getLogs(client, args),
    getTransaction: (args: Parameters<typeof getTransaction>[1]) => getTransaction(client, args),
    // The wait for a sent transaction reads these two to tell a late transaction from a replaced one.
    getTransactionCount: (args: Parameters<typeof getTransactionCount>[1]) => getTransactionCount(client, args),
    getTransactionReceipt: (args: Parameters<typeof getTransactionReceipt>[1]) => getTransactionReceipt(client, args),
    readContract: (args: Parameters<typeof readContract>[1]) => readContract(client, args),
    simulateContract: (args: Parameters<typeof simulateContract>[1]) => simulateContract(client, args),
    // Only after a transaction is sent, so it loads then (it brings block watching with it).
    waitForTransactionReceipt: async (args: WaitArgs) =>
      (await import("viem/actions")).waitForTransactionReceipt(waitClient(client, args.hash), args),
  };
}

// Typed as PublicClient for the call sites; only the actions above exist at runtime.
function streamClient(batch: boolean): PublicClient {
  const base = createClient({
    chain: sepolia,
    ...(batch ? { batch: { multicall: { wait: 50 } } } : {}),
    transport: transport(),
  });
  return { ...base, ...streamActions(base) } as unknown as PublicClient;
}

let client: PublicClient | null = null;

function browserReadClient(): PublicClient {
  client ??= streamClient(true);
  return client;
}

let logClient: PublicClient | null = null;

/** Log scans, without multicall batching; the server's RPC keeps the instance's history. */
function browserLogClient(): PublicClient {
  logClient ??= streamClient(false);
  return logClient;
}

registerStreamClients({ read: browserReadClient, logs: browserLogClient });

export { getStreamClient, STREAM_CHAIN } from "./clientSource";
