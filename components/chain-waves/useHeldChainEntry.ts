"use client";

import { useSyncExternalStore } from "react";
import { heldEntryIn } from "@/lib/chain-waves/heldWrites";
import { useChainViewer } from "./useChainViewer";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

/** The followed writes, once the follower has loaded; none before. */
let followed: () => readonly InBlockRecord[] = () => [];

const subscribe = (onChange: () => void): (() => void) => {
  let stop: (() => void) | undefined;
  let closed = false;
  // The follower loads with the first page that holds an entry; until it
  // has, nothing is held here. It takes up what a reload or another tab
  // left, so a page opened anew holds what this browser holds.
  const start = async (): Promise<void> => {
    const { followedInBlock, resumeInBlock, subscribeInBlockChanges } =
      await import("@/lib/chain-waves/inBlockWatch");
    followed = followedInBlock;
    if (closed) {
      return;
    }
    stop = subscribeInBlockChanges(onChange);
    resumeInBlock();
    onChange();
  };
  start().catch(() => undefined);
  return () => {
    closed = true;
    stop?.();
  };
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
    () => (waveId ? heldEntryIn(followed(), waveId, viewer) : null),
    () => null
  );
}
