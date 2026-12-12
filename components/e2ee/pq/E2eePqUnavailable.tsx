"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";

export function E2eePqUnavailable() {
  const locale = useBrowserLocale();
  return (
    <output className="tw-block tw-text-sm tw-leading-6 tw-text-iron-300">
      {t(locale, "e2ee.pq.error.unavailableNow")}
    </output>
  );
}
