"use client";

import { createNudgeSnoozeStorage } from "../nudgeSnoozeStorage";

/** "Remind me" for the inbox reminder to turn on post-quantum protection. */
export const pqNudgeStorage = createNudgeSnoozeStorage({
  keyPrefix: "6529:e2ee:pq-nudge:",
  changeEvent: "6529:e2ee:pq-nudge-change",
});
