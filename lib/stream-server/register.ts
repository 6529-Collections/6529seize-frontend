import "server-only";

import type { PublicClient } from "viem";

import { registerStreamClients } from "@/lib/stream/clientSource";

import { getStreamServerClient } from "./client";

/**
 * Registers the guarded server client for the lib/stream reads (see
 * lib/stream/clientSource.ts). Imported for its effect by the server's Stream
 * reads, so the route handlers read Sepolia only through STREAM_RPC_URL.
 */
const serverClient = (): PublicClient => getStreamServerClient() as PublicClient;

registerStreamClients({ read: serverClient, logs: serverClient });
