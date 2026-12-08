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
import { SnowfroRoom } from "../../_squiggle/snowfro/SnowfroRoom";
import { snowfroChain } from "../../_squiggle/snowfro/snowfroModel";

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "snowfro");
}

export default async function SnowfroRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  const state = await getSquiggleTokenSet();
  const chain =
    state.status === "ready"
      ? snowfroChain(state.set, squiggleFacts(state.set))
      : null;
  return (
    <RoomShell room="snowfro">
      {chain === null ? (
        <div className="tw-mb-12">
          <TokenSetUnavailable retryHref={squiggleRoutes.room("snowfro")} />
        </div>
      ) : null}
      <SnowfroRoom chain={chain} />
    </RoomShell>
  );
}
