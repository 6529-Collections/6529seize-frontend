import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import { squiggleNumbers } from "../../_squiggle/numbers/numbersModel";
import type { Metadata } from "next";
import { connection } from "next/server";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { NumbersRoom } from "../../_squiggle/numbers/NumbersRoom";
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
  return roomMetadata(params, "numbers");
}

export default async function NumbersRoomPage({ params }: SlugParams) {
  await connection();
  await requireSquiggleSeries(params);
  const state = await getSquiggleTokenSet();
  return (
    <RoomShell room="numbers">
      {state.status === "ready" ? (
        <NumbersRoom
          numbers={squiggleNumbers(state.set, squiggleFacts(state.set))}
          set={{
            evidenceBlock: state.set.evidenceBlock,
            evidenceUnix: state.set.evidenceUnix,
          }}
          cid={state.cid}
        />
      ) : (
        <TokenSetUnavailable retryHref={squiggleRoutes.room("numbers")} />
      )}
    </RoomShell>
  );
}
