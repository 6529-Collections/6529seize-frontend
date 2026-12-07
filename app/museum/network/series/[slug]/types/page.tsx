import type { Metadata } from "next";
import { connection } from "next/server";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { RoomShell } from "../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  roomMetadata,
  TokenSetUnavailable,
  type SlugParams,
} from "../../_squiggle/roomPage";
import { TypesRoom } from "../../_squiggle/types/TypesRoom";

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "types");
}

export default async function TypesRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  const state = await getSquiggleTokenSet();
  return (
    <RoomShell room="types">
      {state.status === "ready" ? (
        <TypesRoom facts={squiggleFacts(state.set)} />
      ) : (
        <TokenSetUnavailable retryHref={squiggleRoutes.room("types")} />
      )}
    </RoomShell>
  );
}
