"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";

/**
 * "Encrypted backup: on / off / not restored here" in the security status.
 * Loaded only where the line shows, so its code and copy stay out of every
 * page's bundle.
 */
export default function DeviceSecurityBackupLine({
  state,
}: {
  readonly state: "on" | "off" | "elsewhere";
}) {
  const locale = useBrowserLocale();
  const status =
    state === "elsewhere" ? (
      t(locale, "e2ee.backupLine.elsewhere")
    ) : (
      <strong key="status" className="tw-font-bold">
        {t(locale, state === "on" ? "e2ee.deviceStatus.on" : "e2ee.deviceStatus.off")}
      </strong>
    );
  return (
    <span>{tRich(locale, "e2ee.backupLine.label", { status })}</span>
  );
}
