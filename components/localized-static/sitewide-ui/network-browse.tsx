"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";

export function LocalizedNetworkBrowseLoadingWavesStatus() {
  const locale = useBrowserLocale();
  return t(locale, "networkBrowse.loadingWavesStatus");
}
