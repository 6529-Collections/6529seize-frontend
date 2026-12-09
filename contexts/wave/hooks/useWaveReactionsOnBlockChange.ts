import { DropSize } from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import { subscribeToProfileBlockChanges } from "@/services/content-moderation/content-moderation-query";
import { useEffect } from "react";
import type useWaveMessagesStore from "./useWaveMessagesStore";

type WaveStore = Pick<
  ReturnType<typeof useWaveMessagesStore>,
  "getCachedWaves" | "getData" | "updateData"
>;

export function useWaveReactionsOnBlockChange({
  getCachedWaves,
  getData,
  updateData,
}: WaveStore): void {
  useEffect(() => {
    let refreshVersion = 0;
    async function refreshReactions(version: number): Promise<void> {
      try {
        for (const wave of getCachedWaves()) {
          if (version !== refreshVersion) return;
          const previousReactions = new Map(
            wave.drops.flatMap((drop) =>
              drop.type === DropSize.FULL ? [[drop.id, drop.reactions]] : []
            )
          );
          if (!previousReactions.size) continue;
          const drops = await fetchDropsByIds([...previousReactions.keys()]);
          if (version !== refreshVersion) return;

          const reactionsByDrop = new Map(
            drops.map(({ id, reactions }) => [id, reactions])
          );
          const updates = getData(wave.id)?.drops.flatMap((drop) => {
            if (drop.type !== DropSize.FULL) return [];
            const reactions = reactionsByDrop.get(drop.id);
            // Preserve a newer live or optimistic reaction update.
            if (
              !reactions ||
              previousReactions.get(drop.id) !== drop.reactions
            ) {
              return [];
            }
            return [{ ...drop, reactions }];
          });
          if (updates && updates.length > 0) {
            updateData({ key: wave.id, drops: updates });
          }
        }
      } catch (error) {
        console.error(
          "Could not refresh Wave reactions after a block change.",
          error
        );
      }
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
