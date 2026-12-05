import { publicEnv } from "@/config/env";
import { NextResponse } from "next/server";

import { streamNotFound, streamRead } from "@/lib/stream-server/respond";
import {
  chainNowOf,
  parseWorkParams,
  readWork,
} from "@/lib/stream-server/streamData";
import type { StreamWorkResponse } from "@/lib/stream-server/wire";

// Read at request time from the server's cache (10 s live, 5 minutes finished).
export const dynamic = "force-dynamic";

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
    `work:${parsed.token.toLowerCase()}:${parsed.tokenId}`,
    () => readWork(parsed.token, parsed.tokenId),
    ({ chainTime, readAt, ...body }) => {
      const response: StreamWorkResponse = {
        ...body,
        chainNow: chainNowOf({ chainTime, readAt }),
      };
      return NextResponse.json(response, {
        headers: { "Cache-Control": "no-store" },
      });
    }
  );
}
