import { publicEnv } from "@/config/env";
import { NextResponse } from "next/server";

import { streamNotFound, streamRead } from "@/lib/stream-server/respond";
import { chainNowOf, readEditions } from "@/lib/stream-server/streamData";
import type { StreamEditionsResponse } from "@/lib/stream-server/wire";

// Read at request time from the server's cache (15 s), never prerendered at build.
export const dynamic = "force-dynamic";

export function GET() {
  // Only where 6529 Stream is switched on (staging); 404 elsewhere.
  if (publicEnv.STREAM_ENABLED !== true) return streamNotFound();
  return streamRead("editions", readEditions, ({ chainTime, readAt, ...body }) => {
    const response: StreamEditionsResponse = {
      ...body,
      chainNow: chainNowOf({ chainTime, readAt }),
    };
    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  });
}
