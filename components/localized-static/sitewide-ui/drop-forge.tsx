"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

export function LocalizedDropForgeInvalidClaimIdError() {
  const locale = useBrowserLocale();
  return t(locale, "dropForge.invalidClaimIdError");
}
