import type { Metadata } from "next";
import { connection } from "next/server";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { DayZeroRoom } from "../../_squiggle/day0/DayZeroRoom";
import { RoomShell } from "../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  roomMetadata,
  TokenSetUnavailable,
  type SlugParams,
} from "../../_squiggle/roomPage";

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "day-0");
}

export default async function DayZeroRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  const state = await getSquiggleTokenSet();
  return (
    <RoomShell room="day-0">
      {state.status === "ready" ? (
        <DayZeroRoom set={state.set} facts={squiggleFacts(state.set)} />
      ) : (
        <TokenSetUnavailable retryHref={squiggleRoutes.room("day-0")} />
      )}
    </RoomShell>
  );
}
