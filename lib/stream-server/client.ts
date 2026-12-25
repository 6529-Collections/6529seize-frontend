import "server-only";

import { getStreamFallbackRpcUrls, getStreamRpcUrl } from "@/config/streamRpcEnv";
import { createServerPublicClient } from "@/lib/ethereum/serverPublicClient";
import { sepolia } from "viem/chains";

const STREAM_RPC_TIMEOUT_MS = 8_000;

function createStreamServerClient() {
  return createServerPublicClient({
    chain: sepolia,
    rpcUrl: getStreamRpcUrl(),
    fallbackRpcUrls: getStreamFallbackRpcUrls(),
    timeoutMs: STREAM_RPC_TIMEOUT_MS,
    // Rate-limit answers come in short bursts: back off 1 s, 2 s, then 4 s.
    retryCount: 3,
    retryDelay: 1_000,
    // The public endpoints rate-limit bursts; a cold home read touches every sale.
    multicallBatch: true,
  });
}

type StreamServerClient = ReturnType<typeof createStreamServerClient>;

let client: StreamServerClient | undefined;

/** The one server-side Sepolia client for 6529 Stream reads; the browser never calls the RPC. */
export function getStreamServerClient(): StreamServerClient {
  client ??= createStreamServerClient();
  return client;
}
