import type { Metadata } from "next";
import { connection } from "next/server";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { KeptRecord } from "../../_squiggle/kept/KeptRecord";
import { KeptSources } from "../../_squiggle/kept/KeptSources";
import {
  ART_BLOCKS_PARAM,
  artBlocksSwitchedOff,
} from "../../_squiggle/kept/switch";
import { RoomShell } from "../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  roomMetadata,
  TokenSetUnavailable,
  type SlugParams,
} from "../../_squiggle/roomPage";

interface KeptRoomProps extends SlugParams {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "kept");
}

/**
 * Room 7: #6529 running from Art Blocks' server, from the page Art Blocks'
 * on-chain generator returns and from the Museum's copies on IPFS, with a
 * switch that takes Art Blocks' server off the page. The switch's state comes
 * from the address, so an `?artblocks=off` page is sent without Art Blocks'
 * frame at all.
 */
export default async function KeptRoomPage({
  params,
  searchParams,
}: KeptRoomProps) {
  await connection();
  await requireSquiggleSeries(params);
  const state = await getSquiggleTokenSet();
  if (state.status !== "ready") {
    return (
      <RoomShell room="kept">
        <TokenSetUnavailable retryHref={squiggleRoutes.room("kept")} />
      </RoomShell>
    );
  }
  const hash = state.set.tokens[MUSEUM_TOKEN]!.hash;
  const off = artBlocksSwitchedOff((await searchParams)[ART_BLOCKS_PARAM]);
  return (
    <RoomShell room="kept">
      <KeptSources hash={hash} initialArtBlocksOff={off} />
      <KeptRecord />
    </RoomShell>
  );
}
