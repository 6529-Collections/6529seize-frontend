"use client";

import {
  createNudgeSnoozeStorage,
  type NudgeSnoozeState,
  useNudgeSnoozeState,
} from "../nudgeSnoozeStorage";

const storage = createNudgeSnoozeStorage({
  keyPrefix: "6529:e2ee:backup-nudge:",
  changeEvent: "6529:e2ee:backup-nudge-change",
});

/**
 * Hides the backup reminder for this profile: 7 days the first time, then
 * 30. Clearing the site's data brings it back, which is when it matters.
 */
export function snoozeBackupNudge(profileId: string, now: number): void {
  storage.snooze(profileId, now);
}

/** The profile's reminder state, as stored text (stable for React). */
export function useBackupNudgeState(
  profileId: string | null
): NudgeSnoozeState {
  return useNudgeSnoozeState(storage, profileId);
}
