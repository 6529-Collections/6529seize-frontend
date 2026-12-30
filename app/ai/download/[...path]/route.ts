import { resolveAiReleaseDownload } from "@/lib/ai-page/releaseDownload";

function plain(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

/**
 * /ai/download/<file>, or /ai/download/<version>/<file> with the newest
 * release's version. Full notes from a format 1 list come back as plain
 * text. Other listed files redirect to a URL that works for five minutes.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await params;
  const result = await resolveAiReleaseDownload(path);
  if (result.state === "notes") {
    return new Response(result.body, {
      headers: {
        "Cache-Control": "no-store, no-transform",
        "Content-Length": String(result.body.byteLength),
        "Content-Type": "text/plain; charset=utf-8",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }
  if (result.state === "notes-unavailable") {
    return plain(503, "The release notes are unavailable. Try again later.\n");
  }
  if (result.state === "unavailable") {
    return plain(
      503,
      "The release list is unavailable. Try again in a minute.\n"
    );
  }
  if (result.state === "not-found") {
    return plain(404, "The newest release has no file by that name.\n");
  }
  return new Response(null, {
    status: 302,
    headers: {
      "Cache-Control": "no-store",
      Location: result.url,
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
