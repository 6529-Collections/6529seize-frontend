import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";
import WalletConnectBalance from "@/components/wallet-connect-balance/WalletConnectBalance";
import Image from "next/image";
import type { CSSProperties } from "react";

export default function StandaloneMintPageTopBar() {
  const locale = useBrowserLocale();

  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-items-center tw-gap-4 md:tw-flex-row md:tw-items-center md:tw-justify-between md:tw-gap-6">
      <div className="tw-flex tw-items-center tw-justify-center tw-gap-3">
        <Image unoptimized src="/6529.svg" alt="6529" width={28} height={28} />
        <span className="tw-text-xl tw-font-bold tw-text-white">
          {t(locale, "artBrowse.memesMintPageTitle")}
        </span>
      </div>
      <div
        className="tw-flex tw-justify-center md:tw-justify-end"
        style={
          {
            "--apkt-tokens-core-backgroundAccentPrimary": "#3F69FC",
            "--apkt-tokens-core-backgroundAccentPrimary-base": "#3F69FC",
            "--apkt-tokens-theme-textInvert": "#FFFFFF",
            "--apkt-tokens-theme-iconInverse": "#FFFFFF",
            "--apkt-borderRadius-2": "10px",
            "--apkt-borderRadius-3": "12px",
          } as CSSProperties
        }
      >
        <WalletConnectBalance />
      </div>
    </div>
  );
}
