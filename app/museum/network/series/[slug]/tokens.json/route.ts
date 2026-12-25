import { connection } from "next/server";
import { SQUIGGLE_SERIES_SLUG } from "@/lib/museum/squiggle/exhibition";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";

/*
 * The Chromie Squiggle explorer's index: every hash, mint time and phase,
 * taken from the token set the server read by CID from IPFS and checked
 * against its SHA-256. The answer names that CID, so the browser can say
 * where the data came from. A CID's bytes never change, so a good answer
 * may be cached for a day.
 */

function json(body: unknown, status: number, cacheControl: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": cacheControl,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
): Promise<Response> {
  await connection();
  const { slug } = await params;
  if (slug !== SQUIGGLE_SERIES_SLUG) {
    return json({ status: "not_found" }, 404, "no-store");
  }
  const state = await getSquiggleTokenSet();
  if (state.status !== "ready") {
    return json({ status: "unavailable" }, 503, "no-store");
  }
  return json(
    state.index,
    200,
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"
  );
}
