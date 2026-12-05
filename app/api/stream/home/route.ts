import { NextResponse } from "next/server";

import { streamRead } from "@/lib/stream-server/respond";
import { chainNowOf, readHome } from "@/lib/stream-server/streamData";
import type { StreamHomeResponse } from "@/lib/stream-server/wire";

// Read at request time from the server's cache (15 s), never prerendered at build.
export const dynamic = "force-dynamic";

export function GET() {
  return streamRead("home", readHome, ({ chainTime, readAt, ...body }) => {
    const response: StreamHomeResponse = { ...body, chainNow: chainNowOf({ chainTime, readAt }) };
    return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
  });
}
