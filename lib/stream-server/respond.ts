import "server-only";

import { NextResponse } from "next/server";

import { publicEnv } from "@/config/env";

/** After a failed read, requests for the same thing are answered 503 at once for this long. */
const FAILURE_PAUSE_MS = 5_000;
const failedUntil = new Map<string, number>();

/** The status the /stream pages show as "Sepolia is not answering". */
function unavailable(): NextResponse {
  return NextResponse.json(
    { error: "unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "10" } }
  );
}

export function streamNotFound(): NextResponse {
  return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
}

/**
 * Runs one Stream read for a route handler: 404 where the build has no
 * Sepolia (production), or when the read answers null; 503 when Sepolia does
 * not answer, never a partial answer. The server caches the reads, so the
 * response itself is not cached by browsers or the CDN.
 */
export async function streamRead<T>(
  key: string,
  read: () => Promise<T | null>,
  respond: (value: T) => NextResponse
): Promise<NextResponse> {
  if (publicEnv.DROP_FORGE_TESTNET !== true) return streamNotFound();
  if ((failedUntil.get(key) ?? 0) > Date.now()) return unavailable();
  let value: T | null;
  try {
    value = await read();
  } catch (error) {
    if (failedUntil.size >= 1_000) failedUntil.clear();
    failedUntil.set(key, Date.now() + FAILURE_PAUSE_MS);
    console.error(`6529 Stream read failed: ${key}`, error);
    return unavailable();
  }
  failedUntil.delete(key);
  return value === null ? streamNotFound() : respond(value);
}
