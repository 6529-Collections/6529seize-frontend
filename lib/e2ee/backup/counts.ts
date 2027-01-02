import type { BackupCounts } from "./manager-types";
import type { BackupLocalState } from "./state";

/** Chats and messages in the prints this device uploaded (or restored). */
export const printCounts = (
  local: Pick<BackupLocalState, "groupPrints" | "messagePrints">
): BackupCounts => ({
  chats: Object.keys(local.groupPrints).length,
  messages: Object.keys(local.messagePrints).length,
});

/**
 * What the backup holds: the counts saved by the last completed run, which
 * survive a compaction's reset prints across a reload, else the prints.
 */
export const countsOf = (
  local: BackupLocalState | null
): BackupCounts | null => (local ? (local.counts ?? printCounts(local)) : null);
