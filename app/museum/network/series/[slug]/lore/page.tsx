import type { Metadata } from "next";
import { connection } from "next/server";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { LoreRoom, type MuseumWorkRow } from "../../_squiggle/lore/LoreRoom";
import { loreChain, MUSEUM_WORK_ID } from "../../_squiggle/lore/loreModel";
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
  return roomMetadata(params, "lore");
}

/** #6529's object number and credit line, as the Museum's catalogue gives them. */
async function museumWorkRow(): Promise<MuseumWorkRow | null> {
  const state = await getCatalogue();
  if (state.status !== "ready") return null;
  const work = state.catalogue.workById(MUSEUM_WORK_ID);
  if (work === null) return null;
  const { objectNumber, creditLine } = work;
  if (objectNumber === null || creditLine === null) return null;
  return {
    objectNumber,
    creditLine,
    token: MUSEUM_TOKEN,
  };
}

export default async function LoreRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  const [state, museumWork] = await Promise.all([
    getSquiggleTokenSet(),
    museumWorkRow(),
  ]);
  const chain =
    state.status === "ready"
      ? loreChain(state.set, squiggleFacts(state.set))
      : null;
  return (
    <RoomShell room="lore">
      {chain === null ? (
        <div className="tw-mb-12">
          <TokenSetUnavailable retryHref={squiggleRoutes.room("lore")} />
        </div>
      ) : null}
      <LoreRoom chain={chain} museumWork={museumWork} />
    </RoomShell>
  );
}
