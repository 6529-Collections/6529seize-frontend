import { connection } from "next/server";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { museumSiteOrigin } from "@/lib/museum/catalogue/siteOrigin";
import { iiifManifest } from "@/lib/museum/catalogue/standardsExport";

/*
 * A work's IIIF Presentation 3 manifest, for IIIF viewers: written on the
 * server from the work's verified records by the same exporter the work
 * page runs in the browser. Any site may read it (IIIF viewers fetch
 * manifests across origins); it is cached briefly, as the catalogue is.
 */

const CONTENT_TYPE =
  'application/ld+json;profile="http://iiif.io/api/presentation/3/context.json"';
const CACHE_CONTROL = "public, max-age=300";

function notFound(): Response {
  return new Response("Not found\n", {
    status: 404,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": CACHE_CONTROL,
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workId: string }> }
): Promise<Response> {
  await connection();
  const { workId } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return new Response("The registry could not be read.\n", {
      status: 503,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "60",
      },
    });
  }
  const { catalogue } = state;
  const work = catalogue.workById(workId);
  const standards =
    work === null
      ? null
      : catalogue.standardsFor(work.proof.subjectId, work.href);
  const manifest =
    standards === null
      ? null
      : await iiifManifest(standards.input, museumSiteOrigin()).catch(
          () => null
        );
  if (manifest === null) return notFound();
  return new Response(JSON.stringify(manifest, null, 2), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": CACHE_CONTROL,
      "Content-Type": CONTENT_TYPE,
    },
  });
}
