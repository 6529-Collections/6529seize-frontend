import { renderHook } from "@testing-library/react";
import {
  snoozeBackupNudge,
  useBackupNudgeState,
} from "@/components/e2ee/backup/backupNudgeStorage";

const NOW = Date.UTC(2026, 11, 2, 12, 0);
const KEY_PREFIX = "6529:e2ee:backup-nudge:";

const stateOf = (profileId: string) =>
  renderHook(() => useBackupNudgeState(profileId)).result.current;

const failNextWrite = () =>
  jest.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new Error("QuotaExceededError");
  });

describe("backup reminder storage", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  it("keeps reading another profile's saved snooze after this profile's write fails", () => {
    // Saved earlier (another tab): this tab holds no copy in memory.
    localStorage.setItem(
      `${KEY_PREFIX}profile-a1`,
      JSON.stringify({ snoozedUntil: NOW + 1000, snoozes: 1 })
    );
    failNextWrite();
    snoozeBackupNudge("profile-b1", NOW);
    expect(stateOf("profile-a1")).toEqual({
      snoozedUntil: NOW + 1000,
      snoozes: 1,
    });
    // B's snooze still holds in this tab.
    expect(stateOf("profile-b1").snoozes).toBe(1);
  });

  it("keeps a profile's in-memory snooze after another profile's write succeeds", () => {
    failNextWrite();
    snoozeBackupNudge("profile-a2", NOW);
    snoozeBackupNudge("profile-b2", NOW);
    expect(stateOf("profile-a2").snoozes).toBe(1);
    expect(stateOf("profile-b2").snoozes).toBe(1);
  });
});
