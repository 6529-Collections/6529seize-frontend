import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * Unencrypted ("legacy") DMs are deleted from 6529's servers, backups
 * included, on this date (owner decision 2026-10-31, 6529chain D146). From
 * then the backend refuses new messages in them (`403 LEGACY_DM_CLOSED`).
 * Keep in step with the backend's `LEGACY_DM_DELETION_CUTOFF` default.
 */
export const LEGACY_DM_DELETION_AT = "2026-12-01T00:00:00.000Z";

const DELETION_MS = Date.parse(LEGACY_DM_DELETION_AT);

/**
 * The UTC day the history was purged from 6529's servers: what the copy
 * names and what an export records as its server deletion date. The cutoff
 * above still closes the chats and hides the composer.
 */
export const LEGACY_DM_PURGE_DAY = "2026-12-04T00:00:00.000Z";

/** True from the deletion time on. */
export function isLegacyDmClosed(nowMs: number = Date.now()): boolean {
  return nowMs >= DELETION_MS;
}

/**
 * The day the copy names for the deletion: "Dec 4, 2026" in en-US,
 * "4 Dec 2026" in en-GB, the UTC calendar day.
 */
export function formatLegacyDmPurgeDate(locale: SupportedLocale): string {
  return formatUtcDate(locale, Date.parse(LEGACY_DM_PURGE_DAY), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
