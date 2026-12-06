import { connection } from "next/server";
import { isAddress } from "viem";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { mainnetClient, readSignersReport } from "@/lib/museum/safeSigners";
import { cachedSignersReport } from "@/lib/museum/safeSignersCache";

/*
 * The signers of the Safe that the Museum's records name, with each
 * signer's ENS name and 6529-chain identity and the last change of signers
 * or threshold, served to the About page as one answer. The server reads
 * them through 6529's RPC and gateway, starting a read at most once every
 * ten minutes in each server process, whether the last one succeeded or
 * failed (see safeSignersCache.ts). The Safe comes from the records; the
 * route takes no address from the caller.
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

function unavailable(): Response {
  return json({ status: "unavailable" }, 503, "no-store");
}

export async function GET(): Promise<Response> {
  await connection();
  const state = await getCatalogue();
  const custody =
    state.status === "ready" ? state.catalogue.source.custodyAccount : null;
  if (custody === null || !isAddress(custody)) return unavailable();
  const cached = await cachedSignersReport(custody, (safe) =>
    readSignersReport(mainnetClient(RPC_TIMEOUT_MS), safe)
  );
  if (cached === null) return unavailable();
  return json(
    { status: "ready", stale: cached.stale, report: cached.report },
    200,
    "public, max-age=60, s-maxage=600"
  );
}
