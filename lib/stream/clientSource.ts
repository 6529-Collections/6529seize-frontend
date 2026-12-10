import type { PublicClient } from "viem";
import { sepolia } from "viem/chains";

/**
 * Where the lib/stream reads get their Sepolia clients. The browser registers
 * its clients when `./client` loads (that module is client-only); the server's
 * route handlers register the guarded server client through
 * `@/lib/stream-server/register`. A read made before either has registered
 * throws, so a page never reads from an unintended endpoint.
 */
interface StreamClientProvider {
  readonly read: () => PublicClient;
  readonly logs: () => PublicClient;
}

let provider: StreamClientProvider | null = null;

export function registerStreamClients(next: StreamClientProvider): void {
  provider = next;
}

function current(): StreamClientProvider {
  if (!provider) throw new Error("No Stream client is registered for this environment");
  return provider;
}

/** The client for contract reads, simulations and receipts. */
export function getStreamClient(): PublicClient {
  return current().read();
}

/** The client for event log scans, and for reads that must not share a multicall batch (it does not batch). */
export function getStreamLogClient(): PublicClient {
  return current().logs();
}

export const STREAM_CHAIN = sepolia;
