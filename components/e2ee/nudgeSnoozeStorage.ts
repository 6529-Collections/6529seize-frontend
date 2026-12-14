"use client";

import { useSyncExternalStore } from "react";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The first "remind me" waits a week, every later one a month. */
const FIRST_SNOOZE_MS = 7 * DAY_MS;
const LATER_SNOOZE_MS = 30 * DAY_MS;

export interface NudgeSnoozeState {
  /** Hidden until this time (ms); 0 when never snoozed. */
  readonly snoozedUntil: number;
  readonly snoozes: number;
}

const NONE: NudgeSnoozeState = { snoozedUntil: 0, snoozes: 0 };

function parse(raw: string): NudgeSnoozeState {
  if (!raw) {
    return NONE;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) {
      return NONE;
    }
    const { snoozedUntil, snoozes } = value as Partial<NudgeSnoozeState>;
    return {
      snoozedUntil: typeof snoozedUntil === "number" ? snoozedUntil : 0,
      snoozes: typeof snoozes === "number" ? snoozes : 0,
    };
  } catch {
    return NONE;
  }
}

/** How long the next "remind me" hides the reminder. */
export const nextNudgeSnoozeMs = (state: NudgeSnoozeState): number =>
  state.snoozes === 0 ? FIRST_SNOOZE_MS : LATER_SNOOZE_MS;

interface NudgeSnoozeStorage {
  /**
   * Hides the reminder for this profile: 7 days the first time, then 30,
   * never past `latest` (ms) when it is given. Clearing the site's data
   * brings it back.
   */
  readonly snooze: (profileId: string, now: number, latest?: number) => void;
  readonly subscribe: (listener: () => void) => () => void;
  /** The profile's stored state as text (stable for React). */
  readonly readRaw: (profileId: string) => string;
}

/**
 * Per-profile "remind me later" state of one inbox reminder in local
 * storage, kept in memory for this tab while storage can't be written
 * (private modes, quota), so a cleared storage still brings it back.
 */
export function createNudgeSnoozeStorage({
  keyPrefix,
  changeEvent,
}: {
  readonly keyPrefix: string;
  readonly changeEvent: string;
}): NudgeSnoozeStorage {
  const memory = new Map<string, string>();
  // Per profile: one profile's failed write mustn't change where another's
  // state is read from.
  const failedWrites = new Set<string>();
  const keyFor = (profileId: string) => `${keyPrefix}${profileId}`;

  const readRaw = (profileId: string): string => {
    if (failedWrites.has(profileId)) {
      return memory.get(profileId) ?? "";
    }
    try {
      return globalThis.localStorage.getItem(keyFor(profileId)) ?? "";
    } catch {
      return memory.get(profileId) ?? "";
    }
  };

  /**
   * Another tab changed storage: it is authoritative again for the
   * profiles it touched (all of them when it was cleared), so their
   * in-memory fallback no longer applies.
   */
  const takeStorageChange = (event: StorageEvent) => {
    if (event.key === null) {
      failedWrites.clear();
      memory.clear();
    } else if (event.key.startsWith(keyPrefix)) {
      const profileId = event.key.slice(keyPrefix.length);
      failedWrites.delete(profileId);
      memory.delete(profileId);
    }
  };

  // Installed with the first failed write and kept: another tab's change
  // must reach the fallback even while no reminder is mounted here.
  let invalidationListening = false;
  const keepInvalidating = () => {
    if (invalidationListening) {
      return;
    }
    invalidationListening = true;
    globalThis.addEventListener("storage", takeStorageChange);
  };

  const subscribe = (listener: () => void) => {
    const onStorage = (event: StorageEvent) => {
      takeStorageChange(event);
      listener();
    };
    globalThis.addEventListener(changeEvent, listener);
    globalThis.addEventListener("storage", onStorage);
    return () => {
      globalThis.removeEventListener(changeEvent, listener);
      globalThis.removeEventListener("storage", onStorage);
    };
  };

  const snooze = (profileId: string, now: number, latest?: number) => {
    const current = parse(readRaw(profileId));
    const until = now + nextNudgeSnoozeMs(current);
    const next = JSON.stringify({
      snoozedUntil: latest === undefined ? until : Math.min(until, latest),
      snoozes: current.snoozes + 1,
    });
    memory.set(profileId, next);
    try {
      globalThis.localStorage.setItem(keyFor(profileId), next);
      failedWrites.delete(profileId);
    } catch {
      // The in-memory copy keeps it hidden for this tab.
      failedWrites.add(profileId);
      keepInvalidating();
    }
    globalThis.dispatchEvent(new Event(changeEvent));
  };

  return { snooze, subscribe, readRaw };
}

/** The profile's reminder state in `storage`, re-read on every change. */
export function useNudgeSnoozeState(
  storage: NudgeSnoozeStorage,
  profileId: string | null
): NudgeSnoozeState {
  const raw = useSyncExternalStore(
    storage.subscribe,
    () => (profileId ? storage.readRaw(profileId) : ""),
    () => ""
  );
  return parse(raw);
}
