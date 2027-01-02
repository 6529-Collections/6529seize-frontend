"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";

export function E2eePqKeyConflictWarning() {
  const locale = useBrowserLocale();
  return (
    <p
      role="alert"
      className="tw-m-0 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-amber-100"
    >
      {t(locale, "e2ee.pq.keyConflict")}
    </p>
  );
}
