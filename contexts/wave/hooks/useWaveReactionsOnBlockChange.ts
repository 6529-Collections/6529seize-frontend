import { DropSize } from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import { subscribeToProfileBlockChanges } from "@/services/content-moderation/content-moderation-query";
import pLimit from "p-limit";
import { useEffect } from "react";
import type { WaveMessages } from "./types";
import type useWaveMessagesStore from "./useWaveMessagesStore";

type WaveStore = Pick<
  ReturnType<typeof useWaveMessagesStore>,
  "getCachedWaves" | "getData" | "updateData"
>;

const MAX_CONCURRENT_WAVE_REFRESHES = 3;

export function useWaveReactionsOnBlockChange({
  getCachedWaves,
  getData,
  updateData,
}: WaveStore): void {
  useEffect(() => {
    let refreshVersion = 0;
    const limitRefresh = pLimit(MAX_CONCURRENT_WAVE_REFRESHES);
    async function refreshWave(wave: WaveMessages, version: number) {
      if (version !== refreshVersion) return;
      const previousReactions = new Map(
        wave.drops.flatMap((drop) =>
          drop.type === DropSize.FULL ? [[drop.id, drop.reactions]] : []
        )
      );
      if (!previousReactions.size) return;
      const drops = await fetchDropsByIds([...previousReactions.keys()]);
      if (version !== refreshVersion) return;

      const reactionsByDrop = new Map(
        drops.map(({ id, reactions }) => [id, reactions])
      );
      const updates = getData(wave.id)?.drops.flatMap((drop) => {
        if (drop.type !== DropSize.FULL) return [];
        const reactions = reactionsByDrop.get(drop.id);
        // Keep a replacement snapshot, even if the new list has the same contents.
        if (!reactions || previousReactions.get(drop.id) !== drop.reactions) {
          return [];
        }
        return [{ ...drop, reactions }];
      });
      if (updates && updates.length > 0) {
        updateData({ key: wave.id, drops: updates });
      }
    }

    async function refreshReactions(version: number): Promise<void> {
      await Promise.all(
        getCachedWaves().map((wave) =>
          limitRefresh(async () => {
            try {
              await refreshWave(wave, version);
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

    const unsubscribe = subscribeToProfileBlockChanges(() => {
      void refreshReactions(++refreshVersion);
    });

    return () => {
      refreshVersion++;
      unsubscribe();
    };
  }, [getCachedWaves, getData, updateData]);
}
