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
    const unsubscribe = subscribeToProfileBlockChanges(() => {
      const version = ++refreshVersion;
      void import("./wave-reaction-refresh")
        .then(({ refreshWaveReactions }) =>
          refreshWaveReactions(store, () => version === refreshVersion)
        )
        .catch((error: unknown) =>
          console.error(
            "Could not refresh Wave reactions after a block change.",
            error
          )
        );
    });

    return () => {
      refreshVersion++;
      unsubscribe();
    };
  }, [getCachedWaves, getData, getReactionVersion, updateData]);
}
