import { publicEnv } from "@/config/env";
import { NextResponse } from "next/server";

import { streamNotFound } from "@/lib/stream-server/respond";
import { forwardStreamRpc, parseStreamRpcRequest } from "@/lib/stream-server/rpcProxy";

// Every call is forwarded at request time; nothing is prerendered.
export const dynamic = "force-dynamic";

/**
 * The browser's Sepolia reads for 6529 Stream (contract reads, simulations,
 * receipts, block numbers, log scans), answered by the server's own RPC
 * (STREAM_RPC_URL) with its retries, so no page calls a public RPC directly.
 * One JSON-RPC request per call, read methods only.
 */
export async function POST(request: Request) {
  // Only where 6529 Stream is switched on (staging); 404 elsewhere.
  if (publicEnv.STREAM_ENABLED !== true) return streamNotFound();
  const text = await request.text();
  const parsed = parseStreamRpcRequest(text);
  if (!parsed.ok) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: parsed.id, error: { code: -32600, message: parsed.message } },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  const answer = await forwardStreamRpc(parsed.request);
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
