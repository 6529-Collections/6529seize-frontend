import { connection } from "next/server";
import { isAddress } from "viem";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import {
  mainnetClient,
  readSignersReport,
  recordedSignerChange,
} from "@/lib/museum/safeSigners";
import { cachedSignersReport } from "@/lib/museum/safeSignersCache";

/*
 * The signers of the Safe that the Museum's records name, with each
 * signer's ENS name and 6529-chain identity and the last change of signers
 * or threshold, served to the About page as one answer. The server reads
 * them through 6529's RPC and gateway, starting a read at most once every
 * ten minutes in each server process, whether the last one succeeded or
 * failed (see safeSignersCache.ts). A good answer may be cached until it is
 * ten minutes old; a stale one is not cached. The Safe comes from the
 * records; the route takes no address from the caller. When the live
 * look-back finds no change, the last change comes from the Museum's
 * newest custody reading of the Safe in the records.
 */

const RPC_TIMEOUT_MS = 15_000;

function json(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": cacheControl,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

/** Caching that ends when a good answer is ten minutes old; none when stale. */
function cachingFor(freshForSeconds: number): string {
  if (freshForSeconds <= 0) return "no-store";
  return `public, max-age=${Math.min(60, freshForSeconds)}, s-maxage=${freshForSeconds}`;
}

function unavailable(): Response {
  return json({ status: "unavailable" }, 503, "no-store");
}

export async function GET(): Promise<Response> {
  await connection();
  const state = await getCatalogue();
  if (state.status !== "ready") return unavailable();
  const { catalogue } = state;
  const custody = catalogue.source.custodyAccount;
  if (custody === null || !isAddress(custody)) return unavailable();
  const recorded = recordedSignerChange(
    catalogue.view.snapshot.records,
    custody
  );
  const cached = await cachedSignersReport(custody, (safe) =>
    readSignersReport(mainnetClient(RPC_TIMEOUT_MS), safe, fetch, recorded)
  );
  if (cached === null) return unavailable();
  return json(
    { status: "ready", stale: cached.stale, report: cached.report },
    200,
    cachingFor(cached.freshForSeconds)
  );
}
