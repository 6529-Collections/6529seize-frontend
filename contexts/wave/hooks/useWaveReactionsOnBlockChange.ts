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
    let controller: AbortController | undefined;
    const store = { getCachedWaves, getData, getReactionVersion, updateData };
    async function refresh(signal: AbortSignal): Promise<void> {
      try {
        const { refreshWaveReactions } =
          await import("./wave-reaction-refresh");
        await refreshWaveReactions(store, signal);
      } catch (error) {
        if (signal.aborted) return;
        console.error(
          "Could not refresh Wave reactions after a block change.",
          error
        );
      }
    }

    const unsubscribe = subscribeToProfileBlockChanges(() => {
      controller?.abort();
      controller = new AbortController();
      void refresh(controller.signal);
    });

    return () => {
      controller?.abort();
      unsubscribe();
    };
  }, [getCachedWaves, getData, getReactionVersion, updateData]);
}
