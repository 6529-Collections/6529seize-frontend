import { subscribeToProfileBlockChanges } from "@/services/content-moderation/profile-block-changes";
import { useEffect } from "react";
import type useWaveMessagesStore from "./useWaveMessagesStore";

export type WaveReactionStore = Pick<
  ReturnType<typeof useWaveMessagesStore>,
  "getCachedWaves" | "getData" | "getReactionVersion" | "updateData"
>;

export function useWaveReactionsOnBlockChange({
  getCachedWaves,
  getData,
  getReactionVersion,
  updateData,
}: WaveReactionStore): void {
  useEffect(() => {
    let refreshVersion = 0;
    const store = { getCachedWaves, getData, getReactionVersion, updateData };
    async function refresh(version: number): Promise<void> {
      try {
        const { refreshWaveReactions } =
          await import("./wave-reaction-refresh");
        await refreshWaveReactions(store, () => version === refreshVersion);
      } catch (error) {
        console.error(
          "Could not refresh Wave reactions after a block change.",
          error
        );
      }
    }

    const unsubscribe = subscribeToProfileBlockChanges(() => {
      void refresh(++refreshVersion);
    });

    return () => {
      refreshVersion++;
      unsubscribe();
    };
  }, [getCachedWaves, getData, getReactionVersion, updateData]);
}
