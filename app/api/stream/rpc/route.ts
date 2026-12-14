import { publicEnv } from "@/config/env";
import { NextResponse, type NextRequest } from "next/server";

import { createClientRateLimiter } from "@/lib/security/clientRateLimit";
import { streamNotFound } from "@/lib/stream-server/respond";
import {
  forwardStreamRpc,
  parseStreamRpcRequest,
  readStreamRpcBody,
  refuseStreamRpcRequest,
} from "@/lib/stream-server/rpcProxy";

// Every call is forwarded at request time; nothing is prerendered.
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * A page reading a busy sale makes a few calls a second; this leaves room for
 * that and caps how often one client asks. The method and target checks in
 * lib/stream-server/rpcProxy.ts keep the relay to Stream reads.
 */
const enforceRateLimit = createClientRateLimiter({
  limit: 300,
  windowMs: 60_000,
  errorMessage: "Too many 6529 Stream reads",
});

function refused(id: string | number | null, message: string) {
  return NextResponse.json(
    { jsonrpc: "2.0", id, error: { code: -32600, message } },
    { status: 400, headers: NO_STORE }
  );
}

/**
 * The browser's Sepolia reads for 6529 Stream (contract reads, simulations,
 * receipts, block numbers, log scans), answered by the server's own RPC
 * (STREAM_RPC_URL) with its retries, so no page calls a public RPC directly.
 * lib/stream-server/rpcProxy.ts says what is relayed and what is refused.
 */
export async function POST(request: NextRequest) {
  // Only where STREAM_ENABLED is on; 404 elsewhere.
  if (publicEnv.STREAM_ENABLED !== true) return streamNotFound();
  const limited = enforceRateLimit(request);
  if (limited) return limited;
  const body = await readStreamRpcBody(request);
  if (body === null) return refused(null, "Request too large.");
  const parsed = parseStreamRpcRequest(body);
  if (!parsed.ok) return refused(parsed.id, parsed.message);
  const refusal = await refuseStreamRpcRequest(parsed.request);
  if (refusal) return refused(parsed.request.id, refusal);
  return NextResponse.json(await forwardStreamRpc(parsed.request), { headers: NO_STORE });
}
