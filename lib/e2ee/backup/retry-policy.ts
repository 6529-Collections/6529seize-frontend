import type { BackupFailureCode } from "./errors";

const RETRY_MS = 5 * 60_000;
/** Today's upload budget (429) refills slowly: no point asking sooner. */
const RATE_LIMITED_RETRY_MS = 60 * 60_000;

/**
 * How a failed run is tried again: after `afterMs` on its own (never when
 * null), and whether a change in the engine's history tries it sooner.
 * - A network or server error: on the next change, or in five minutes.
 * - This device not set up yet: when the engine changes (it gets ready).
 * - Today's upload budget used up: in an hour, not on every new message.
 * - What the same upload can't get past (full storage, a segment too large,
 *   unreadable data): only when asked again (Back up now, Try again, a new
 *   recovery code) or after a reload.
 * - A generation replaced or turned off elsewhere: never; it is gone.
 * The restore-only codes don't come from a backup run; they never retry.
 */
export const FAILURE_RETRY: Readonly<
  Record<
    BackupFailureCode,
    { readonly afterMs: number | null; readonly onChange: boolean }
  >
> = {
  E2EE_BACKUP_FAILED: { afterMs: RETRY_MS, onChange: true },
  E2EE_BACKUP_NOT_READY: { afterMs: null, onChange: true },
  E2EE_RATE_LIMITED: { afterMs: RATE_LIMITED_RETRY_MS, onChange: false },
  E2EE_BACKUP_QUOTA: { afterMs: null, onChange: false },
  E2EE_BACKUP_SEGMENT_TOO_LARGE: { afterMs: null, onChange: false },
  E2EE_BACKUP_CORRUPT: { afterMs: null, onChange: false },
  E2EE_BACKUP_REPLACED: { afterMs: null, onChange: false },
  E2EE_BACKUP_CODE_FORMAT: { afterMs: null, onChange: false },
  E2EE_BACKUP_WRONG_CODE: { afterMs: null, onChange: false },
  E2EE_BACKUP_NONE: { afterMs: null, onChange: false },
};
