import type { Metadata } from "next";
import { connection } from "next/server";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import {
  AcquisitionRoom,
  AcquisitionUnavailable,
} from "../../_squiggle/acquisition/AcquisitionRoom";
import { acquisitionRoomModel } from "../../_squiggle/acquisition/acquisitionModel";
import { RoomShell } from "../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  roomMetadata,
  type SlugParams,
} from "../../_squiggle/roomPage";

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "acquisition");
}

export default async function AcquisitionRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  const state = await getCatalogue();
  const model =
    state.status === "ready" ? acquisitionRoomModel(state.catalogue) : null;
  return (
    <RoomShell room="acquisition">
      {model === null ? (
        <AcquisitionUnavailable
          retryHref={squiggleRoutes.room("acquisition")}
        />
      ) : (
        <AcquisitionRoom model={model} />
      )}
    </RoomShell>
  );
}
