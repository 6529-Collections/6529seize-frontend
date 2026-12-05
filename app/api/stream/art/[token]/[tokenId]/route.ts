import { publicEnv } from "@/config/env";
import { NextResponse } from "next/server";

import { streamNotFound, streamRead } from "@/lib/stream-server/respond";
import { parseWorkParams, readArtFile } from "@/lib/stream-server/streamData";

// Read at request time from the server's cache (1 hour), never prerendered at build.
export const dynamic = "force-dynamic";

/**
 * A Stream work's on-chain picture, as the image bytes. The art is bound to its
 * token by content hash, so browsers may keep it for an hour. An SVG can carry
 * script, so every response is sandboxed and never sniffed as another type.
 */
export async function GET(
  _request: Request,
  {
    params,
  }: {
    readonly params: Promise<{
      readonly token: string;
      readonly tokenId: string;
    }>;
  }
) {
  // Only where 6529 Stream is switched on (staging); 404 elsewhere.
  if (publicEnv.STREAM_ENABLED !== true) return streamNotFound();
  const { token, tokenId } = await params;
  const parsed = parseWorkParams(token, tokenId);
  if (!parsed) return streamNotFound();
  return streamRead(
    `art:${parsed.token.toLowerCase()}:${parsed.tokenId}`,
    () => readArtFile(parsed.token, parsed.tokenId),
    (art) =>
      new NextResponse(Buffer.from(art.base64, "base64"), {
        headers: {
          "Content-Type": art.mimeType,
          "Cache-Control": "public, max-age=3600, s-maxage=3600",
          "Content-Security-Policy":
            "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
          "X-Content-Type-Options": "nosniff",
        },
      })
  );
}
