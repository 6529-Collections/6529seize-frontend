"use client";

import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";

const SHORTCUT_CLASS =
  "tw-inline-flex tw-min-h-10 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-px-4 tw-text-sm tw-font-semibold tw-no-underline tw-transition-colors";

/** Send, Claim and "Ask for $fake6529": shortcuts into the Transactions page. */
export default function WalletShortcuts() {
  const locale = useBrowserLocale();
  if (!isTransactionsPageOn()) {
    return null;
  }
  return (
    <nav
      aria-label={t(locale, "identityPage.wallets.shortcutsLabel")}
      className="tw-flex tw-flex-wrap tw-gap-2"
      data-wallet-shortcuts=""
    >
      <Link
        href="/transactions/send"
        className={`${SHORTCUT_CLASS} tw-border-white tw-bg-white tw-text-black desktop-hover:hover:tw-bg-iron-200`}
      >
        {t(locale, "identityPage.wallets.send")}
      </Link>
      <Link
        href="/transactions/claim"
        className={`${SHORTCUT_CLASS} tw-border-iron-700 tw-bg-iron-900 tw-text-iron-100 desktop-hover:hover:tw-bg-iron-800`}
      >
        {t(locale, "identityPage.wallets.claim")}
      </Link>
      <Link
        href="/transactions/ask"
        className={`${SHORTCUT_CLASS} tw-border-iron-700 tw-bg-iron-900 tw-text-iron-100 desktop-hover:hover:tw-bg-iron-800`}
      >
        {t(locale, "identityPage.wallets.ask")}
      </Link>
    </nav>
  );
}
