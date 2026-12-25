"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/browser-wallet-network";

export function LocalizedBrowserWalletNetworkFetchingWalletsStatus() {
  const locale = useBrowserLocale();
  return t(locale, "browserWalletNetwork.fetchingWalletsStatus");
}

export function LocalizedBrowserWalletNetworkNoWalletsFound() {
  const locale = useBrowserLocale();
  return t(locale, "browserWalletNetwork.noWalletsFound");
}
