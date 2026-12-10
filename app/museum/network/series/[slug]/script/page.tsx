import type { Metadata } from "next";
import { connection } from "next/server";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";
import { RoomShell } from "../../_squiggle/RoomShell";
import {
  requireSquiggleSeries,
  roomMetadata,
  type SlugParams,
} from "../../_squiggle/roomPage";
import { ScriptExplorer } from "../../_squiggle/steps/ScriptExplorer";
import {
  MUSEUM_HASH_FALLBACK,
  parseTokenNumber,
} from "../../_squiggle/steps/stepModel";

interface ScriptRoomProps extends SlugParams {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: SlugParams): Promise<Metadata> {
  await connection();
  return roomMetadata(params, "script");
}

/**
 * Room 3: the script explorer. It opens on #6529, or on the token the
 * address names (`?token=N`). Hashes come from the token set the server
 * read and checked; #6529's hash is fixed on chain, so the room still draws
 * it when the set cannot be read, and the browser asks for any other token.
 */
export default async function ScriptRoomPage({
  params,
  searchParams,
}: ScriptRoomProps) {
  await connection();
  await requireSquiggleSeries(params);
  const query = await searchParams;
  const asked =
    typeof query["token"] === "string"
      ? (parseTokenNumber(query["token"]) ?? MUSEUM_TOKEN)
      : MUSEUM_TOKEN;
  const state = await getSquiggleTokenSet();
  const tokens = state.status === "ready" ? state.set.tokens : null;
  const museum = {
    id: MUSEUM_TOKEN,
    hash: tokens?.at(MUSEUM_TOKEN)?.hash ?? MUSEUM_HASH_FALLBACK,
  };
  const found = tokens?.[asked];
  const initial =
    found === undefined ? museum : { id: asked, hash: found.hash };
  const pending = found === undefined && asked !== MUSEUM_TOKEN ? asked : null;
  return (
    <RoomShell room="script">
      <ScriptExplorer
        key={initial.id}
        museum={museum}
        initial={initial}
        pending={pending}
      />
    </RoomShell>
  );
}
