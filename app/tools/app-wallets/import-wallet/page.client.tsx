"use client";

import AppWalletImport from "@/components/app-wallets/AppWalletImport";
import { DELEGATION_PAGE_MAIN_CLASS_NAME } from "@/components/delegation/delegation-ui";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/browser-wallet-network";

export default function AppWalletImportPage() {
  const locale = useBrowserLocale();
  const title = t(locale, "browserWalletNetwork.importAppWallet");
  useSetTitle(`${title} | ${t(locale, "tools.index.metadata.title")}`);

  return (
    <div className={DELEGATION_PAGE_MAIN_CLASS_NAME}>
      <AppWalletImport />
    </div>
  );
}
