import { DropSize } from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import pLimit from "p-limit";
import type { WaveReactionStore } from "./useWaveReactionsOnBlockChange";

const limitRefresh = pLimit(3);

export async function refreshWaveReactions(
  {
    getCachedWaves,
    getData,
    getReactionVersion,
    updateData,
  }: WaveReactionStore,
  isCurrent: () => boolean
): Promise<void> {
  if (!isCurrent()) return;

  async function refreshWave(waveId: string) {
    if (!isCurrent()) return;
    const wave = getData(waveId);
    if (!wave) return;
    const previousReactions = new Map(
      wave.drops.flatMap((drop) =>
        drop.type === DropSize.FULL
          ? [
              [
                drop.id,
                {
                  reactions: drop.reactions,
                  version: getReactionVersion(waveId, drop.id),
                },
              ] as const,
            ]
          : []
      )
    );
    if (!previousReactions.size) return;
    const drops = await fetchDropsByIds([...previousReactions.keys()]);
    if (!isCurrent()) return;

    const reactionsByDrop = new Map(
      drops.map(({ id, reactions }) => [id, reactions])
    );
    const updates = getData(waveId)?.drops.flatMap((drop) => {
      if (drop.type !== DropSize.FULL) return [];
      const previous = previousReactions.get(drop.id);
      if (!previous) return [];
      const reactions = reactionsByDrop.get(drop.id);
      if (
        !reactions ||
        previous.reactions !== drop.reactions ||
        previous.version !== getReactionVersion(waveId, drop.id)
      ) {
        return [];
      }
      return [{ ...drop, reactions }];
    });
    if (updates && updates.length > 0) {
      updateData({ key: waveId, drops: updates });
    }
  }

  await Promise.all(
    getCachedWaves().map(({ id }) =>
      limitRefresh(async () => {
        try {
          await refreshWave(id);
        } catch (error) {
          console.error(
            "Could not refresh Wave reactions after a block change.",
            error
          );
        }
      })
    )
  );
}
