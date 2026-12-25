import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-network";
import Link from "next/link";
import useCapacitor from "@/hooks/useCapacitor";
import { DELEGATION_CARD_CLASS_NAME } from "@/components/delegation/delegation-ui";

export default function AppWalletsUnsupported() {
  const locale = useBrowserLocale();

  const capacitor = useCapacitor();

  return (
    <section className={`${DELEGATION_CARD_CLASS_NAME} tw-p-5 sm:tw-p-6`}>
      <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300">
        {capacitor.isCapacitor
          ? t(locale, "browserWalletNetwork.updateAppForAppWallets")
          : t(locale, "browserWalletNetwork.appWalletsUnsupportedPlatform")}
      </p>
      <Link
        href="/"
        className="desktop-hover:hover:tw-text-primary-200 tw-mt-4 tw-inline-flex tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline tw-transition-colors"
      >
        {t(locale, "acceptConnection.home").toLocaleUpperCase(locale)}
      </Link>
    </section>
  );
}
