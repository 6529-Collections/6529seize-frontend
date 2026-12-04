"use client";

import { useE2eeBackup } from "@/hooks/e2ee/useE2eeBackup";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import type { E2eeBackupSnapshot } from "@/lib/e2ee/backup";
import { BackupSetupLink } from "../backup/BackupSetupLink";

/**
 * What the prompt says about backup before removing chats: it is off, or a
 * backup from another device exists that this browser isn't in.
 */
function getSignOutBackupState(
  phase: E2eeBackupSnapshot["phase"] | undefined
): "off" | "elsewhere" | null {
  if (phase === "off") {
    return "off";
  }
  return phase === "available" ? "elsewhere" : null;
}

/**
 * The sign-out prompt's backup note: removing chats here with no backup of
 * this browser loses them, so it offers backup first, or restore while a
 * backup from another device exists. Loaded only in the prompt, so its code
 * and copy stay out of every page's bundle.
 */
export default function SignOutBackupNote({
  onNavigate,
}: {
  /** Cancels the sign-out: setup or restore waits on Devices & security. */
  readonly onNavigate: () => void;
}) {
  const locale = useBrowserLocale();
  const { snapshot } = useE2eeBackup();
  const state = getSignOutBackupState(snapshot?.phase);
  if (state === null) {
    return null;
  }
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-p-3 sm:tw-flex-row sm:tw-items-center">
      <p className="tw-m-0 tw-flex-1 tw-text-xs tw-leading-5 tw-text-iron-300">
        {t(
          locale,
          state === "off"
            ? "e2ee.signOutBackup.off"
            : "e2ee.signOutBackup.elsewhere"
        )}
      </p>
      {/* Opens setup, or restore while a backup from another device exists. */}
      <BackupSetupLink variant="secondary" onNavigate={onNavigate}>
        {t(
          locale,
          state === "off"
            ? "e2ee.signOutBackup.setUp"
            : "e2ee.backup.action.restore"
        )}
      </BackupSetupLink>
    </div>
  );
}
