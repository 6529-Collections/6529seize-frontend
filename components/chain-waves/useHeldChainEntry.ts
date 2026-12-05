"use client";

import { useSyncExternalStore } from "react";
import { heldEntryIn } from "@/lib/chain-waves/heldWrites";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import {
  followedInBlock,
  resumeInBlock,
  subscribeInBlockChanges,
} from "@/lib/chain-waves/inBlockWatch";

const subscribe = (onChange: () => void): (() => void) => {
  // Takes up what a reload or another tab left, so a page opened anew
  // holds what this browser holds.
  const stop = subscribeInBlockChanges(onChange);
  resumeInBlock();
  return stop;
};

/**
 * The entry in wave `waveId` (6529.io's id) that a block took and whose
 * block isn't final yet, in any form or tab of this browser; null with
 * none, and on the server.
 */
export function useHeldChainEntry(
  waveId: string | null | undefined
): InBlockRecord | null {
  return useSyncExternalStore(
    subscribe,
    () => heldEntryIn(followedInBlock(), waveId),
    () => null
  );
}
