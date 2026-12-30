"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";

export function LocalizedArtBrowseDistributionPlan() {
  const locale = useBrowserLocale();
  return t(locale, "artBrowse.distributionPlan");
}
