"use client";

import { useSyncExternalStore } from "react";

const KEY_PREFIX = "6529:e2ee:backup-nudge:";
const CHANGE_EVENT = "6529:e2ee:backup-nudge-change";
const DAY_MS = 24 * 60 * 60 * 1000;
/** The first "remind me" waits a week, every later one a month. */
const FIRST_SNOOZE_MS = 7 * DAY_MS;
const LATER_SNOOZE_MS = 30 * DAY_MS;

interface BackupNudgeState {
  /** Hidden until this time (ms); 0 when never snoozed. */
  readonly snoozedUntil: number;
  readonly snoozes: number;
}

const NONE: BackupNudgeState = { snoozedUntil: 0, snoozes: 0 };

// Read instead of storage only while it can't be used (private modes,
// quota), so a cleared storage still brings the reminder back.
const memory = new Map<string, string>();
// Per profile: one profile's failed write mustn't change where another's
// state is read from.
const failedWrites = new Set<string>();

const keyFor = (profileId: string) => `${KEY_PREFIX}${profileId}`;

function readRaw(profileId: string): string {
  if (failedWrites.has(profileId)) {
    return memory.get(profileId) ?? "";
  }
  try {
    return globalThis.localStorage.getItem(keyFor(profileId)) ?? "";
  } catch {
    return memory.get(profileId) ?? "";
  }
}

function parse(raw: string): BackupNudgeState {
  if (!raw) {
    return NONE;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) {
      return NONE;
    }
    const { snoozedUntil, snoozes } = value as Partial<BackupNudgeState>;
    return {
      snoozedUntil: typeof snoozedUntil === "number" ? snoozedUntil : 0,
      snoozes: typeof snoozes === "number" ? snoozes : 0,
    };
  } catch {
    return NONE;
  }
}

/** How long the next "remind me" hides the reminder. */
const nextSnoozeMs = (state: BackupNudgeState): number =>
  state.snoozes === 0 ? FIRST_SNOOZE_MS : LATER_SNOOZE_MS;

/**
 * Hides the backup reminder for this profile: 7 days the first time, then
 * 30. Clearing the site's data brings it back, which is when it matters.
 */
export function snoozeBackupNudge(profileId: string, now: number): void {
  const current = parse(readRaw(profileId));
  const next = JSON.stringify({
    snoozedUntil: now + nextSnoozeMs(current),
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
  globalThis.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Another tab changed storage: it is authoritative again for the profiles
 * it touched (all of them when it was cleared), so their in-memory
 * fallback no longer applies.
 */
const takeStorageChange = (event: StorageEvent) => {
  if (event.key === null) {
    failedWrites.clear();
    memory.clear();
  } else if (event.key.startsWith(KEY_PREFIX)) {
    const profileId = event.key.slice(KEY_PREFIX.length);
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
  globalThis.addEventListener(CHANGE_EVENT, listener);
  globalThis.addEventListener("storage", onStorage);
  return () => {
    globalThis.removeEventListener(CHANGE_EVENT, listener);
    globalThis.removeEventListener("storage", onStorage);
  };
};

/** The profile's reminder state, as stored text (stable for React). */
export function useBackupNudgeState(
  profileId: string | null
): BackupNudgeState {
  const raw = useSyncExternalStore(
    subscribe,
    () => (profileId ? readRaw(profileId) : ""),
    () => ""
  );
  return parse(raw);
}
