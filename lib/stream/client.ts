import "client-only";
import { createPublicClient, http, type PublicClient } from "viem";
import { sepolia } from "viem/chains";

import { registerStreamClients } from "./clientSource";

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

let client: PublicClient | null = null;

function browserReadClient(): PublicClient {
  client ??= createPublicClient({
    chain: sepolia,
    batch: { multicall: { wait: 50 } },
    transport: transport(),
  }) as PublicClient;
  return client;
}

let logClient: PublicClient | null = null;

/** Log scans, without multicall batching; the server's RPC keeps the instance's history. */
function browserLogClient(): PublicClient {
  logClient ??= createPublicClient({
    chain: sepolia,
    transport: transport(),
  }) as PublicClient;
  return logClient;
}

registerStreamClients({ read: browserReadClient, logs: browserLogClient });

export { getStreamClient, STREAM_CHAIN } from "./clientSource";
