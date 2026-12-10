import {
  getPendingDropReactionWrite,
  subscribeToDropReactionWrites,
} from "@/helpers/reactions/dropReactionRequestQueue";
import { DropSize } from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import { fetchWaveReactionBatch } from "@/services/api/wave-drop-batch-retry";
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
  signal: AbortSignal
): Promise<void> {
  if (signal.aborted) return;

  async function readReactions(waveId: string, onlyDropId?: string) {
    const deferred = new Map<string, Promise<void> | undefined>();
    const previousReactions = new Map(
      getData(waveId)?.drops.flatMap((drop) => {
        if (
          drop.type !== DropSize.FULL ||
          (onlyDropId && drop.id !== onlyDropId)
        ) {
          return [];
        }
        const pending = getPendingDropReactionWrite(drop.id);
        if (pending) {
          deferred.set(drop.id, pending);
          return [];
        }
        return [
          [
            drop.id,
            {
              reactions: drop.reactions,
              version: getReactionVersion(waveId, drop.id),
            },
          ] as const,
        ];
      })
    );
    if (!previousReactions.size) return deferred;

    const writesDuringRead = new Set<string>();
    const stopWatchingWrites = subscribeToDropReactionWrites((dropId) => {
      if (previousReactions.has(dropId)) writesDuringRead.add(dropId);
    });
    let drops;
    try {
      drops = await fetchDropsByIds([...previousReactions.keys()], {
        signal,
        fetchChunk: fetchWaveReactionBatch,
      });
    } finally {
      stopWatchingWrites();
    }
    if (signal.aborted) return deferred;

    const reactionsByDrop = new Map(
      drops.map(({ id, reactions }) => [id, reactions])
    );
    const updates = getData(waveId)?.drops.flatMap((drop) => {
      if (drop.type !== DropSize.FULL) return [];
      const previous = previousReactions.get(drop.id);
      if (!previous) return [];
      const pending = getPendingDropReactionWrite(drop.id);
      if (pending || writesDuringRead.has(drop.id)) {
        deferred.set(drop.id, pending);
        return [];
      }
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
    return deferred;
  }

  async function refreshWave(
    waveId: string,
    onlyDropId?: string
  ): Promise<void> {
    try {
      const deferred = await limitRefresh(() =>
        signal.aborted ? undefined : readReactions(waveId, onlyDropId)
      );
      if (deferred === undefined || deferred.size === 0 || signal.aborted)
        return;

      // Pending writes settle outside the Wave read limit.
      await Promise.all(
        Array.from(deferred, async ([dropId, settled]) => {
          await settled;
          if (!signal.aborted) await refreshWave(waveId, dropId);
        })
      );
    } catch (error) {
      if (!signal.aborted) {
        console.error(
          "Could not refresh Wave reactions after a block change.",
          error
        );
      }
    }
  }

  await Promise.all(getCachedWaves().map(({ id }) => refreshWave(id)));
}
