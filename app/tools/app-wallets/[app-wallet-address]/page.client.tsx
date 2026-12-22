"use client";

import AppWalletComponent from "@/components/app-wallets/AppWallet";
import { DELEGATION_PAGE_MAIN_CLASS_NAME } from "@/components/delegation/delegation-ui";
import { useTitle } from "@/contexts/TitleContext";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/browser-wallet-network";
import { useEffect } from "react";

export default function AppWalletPage(props: { readonly address: string }) {
  const { setTitle } = useTitle();
  const locale = useBrowserLocale();

  const address = props.address;

  useEffect(() => {
    const section = t(locale, "browserWalletNetwork.appWalletsHeading");
    setTitle(`${formatAddress(address)} | ${section} | 6529.io`);
  }, [address, locale, setTitle]);

  return (
    <div className={DELEGATION_PAGE_MAIN_CLASS_NAME}>
      <AppWalletComponent address={address} />
    </div>
  );
}
