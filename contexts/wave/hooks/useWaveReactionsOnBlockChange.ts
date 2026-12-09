import { DropSize } from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import { subscribeToProfileBlockChanges } from "@/services/content-moderation/content-moderation-query";
import pLimit from "p-limit";
import { useEffect } from "react";
import type useWaveMessagesStore from "./useWaveMessagesStore";

type WaveStore = Pick<
  ReturnType<typeof useWaveMessagesStore>,
  "getCachedWaves" | "getData" | "getReactionVersion" | "updateData"
>;

const MAX_CONCURRENT_WAVE_REFRESHES = 3;

export function useWaveReactionsOnBlockChange({
  getCachedWaves,
  getData,
  getReactionVersion,
  updateData,
}: WaveStore): void {
  useEffect(() => {
    let refreshVersion = 0;
    const limitRefresh = pLimit(MAX_CONCURRENT_WAVE_REFRESHES);
    async function refreshWave(waveId: string, version: number) {
      if (version !== refreshVersion) return;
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
      if (version !== refreshVersion) return;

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

    async function refreshReactions(version: number): Promise<void> {
      await Promise.all(
        getCachedWaves().map(({ id }) =>
          limitRefresh(async () => {
            try {
              await refreshWave(id, version);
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
  }, [getCachedWaves, getData, getReactionVersion, updateData]);
}
