"use client";

import { useSyncExternalStore } from "react";
import { heldEntryIn } from "@/lib/chain-waves/heldWrites";
import { useChainViewer } from "./useChainViewer";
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

const subscribeNone = (): (() => void) => () => undefined;

/**
 * The viewer's entry in wave `waveId` (6529.io's id) that a block took
 * and whose block isn't final yet, in any form or tab of this browser;
 * null with none, with no wallet or while acting as a proxy, and on the
 * server. With no wave (entries don't go to the 6529 Network here) it
 * follows nothing.
 */
export function useHeldChainEntry(
  waveId: string | null | undefined
): InBlockRecord | null {
  const viewer = useChainViewer();
  return useSyncExternalStore(
    waveId ? subscribe : subscribeNone,
    () => (waveId ? heldEntryIn(followedInBlock(), waveId, viewer) : null),
    () => null
  );
}
