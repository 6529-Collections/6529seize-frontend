import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoomShell } from "../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  roomMetadata,
  type SlugParams,
} from "../../_squiggle/roomPage";
import { SquiggleExplorer } from "../../_squiggle/SquiggleExplorer";

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "squiggles");
}

export default async function SquigglesRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  return (
    <RoomShell room="squiggles">
      <Suspense fallback={null}>
        <SquiggleExplorer />
      </Suspense>
    </RoomShell>
  );
}
