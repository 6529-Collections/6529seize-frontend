"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  canEditEntry,
  editMinutesLeft,
  editWindowEnd,
  type EntryEditGate,
} from "@/lib/chain-waves/entryEdit";

const MINUTE_MS = 60_000;
const getServerSnapshot = (): number => 0;

/**
 * Whole minutes left to edit the entry, rounded up, or 0 when the viewer
 * may not edit it now (`canEditEntry`). Read again at each whole minute of
 * the time left, at the window's end, and when the window regains focus,
 * so the action goes away when the 15 minutes are over.
 */
export function useEntryEditMinutes(
  gate: Omit<EntryEditGate, "nowMs">
): number {
  const { ruleVersion, viewer, entry, decision } = gate;
  const end = editWindowEnd(entry?.createdMs);
  const getSnapshot = useCallback((): number => {
    const nowMs = Date.now();
    return canEditEntry({ ruleVersion, viewer, entry, decision, nowMs })
      ? editMinutesLeft(entry?.createdMs, nowMs)
      : 0;
  }, [ruleVersion, viewer, entry, decision]);
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (end === null || Date.now() >= end) {
        return () => undefined;
      }
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const schedule = (): void => {
        const remaining = end - Date.now();
        if (remaining <= 0) {
          return;
        }
        // Wake at the next whole minute of the time left.
        timeout = setTimeout(
          () => {
            onChange();
            schedule();
          },
          (remaining % MINUTE_MS || MINUTE_MS) + 1
        );
      };
      schedule();
      globalThis.addEventListener("focus", onChange);
      return () => {
        if (timeout !== undefined) {
          clearTimeout(timeout);
        }
        globalThis.removeEventListener("focus", onChange);
      };
    },
    [end]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
