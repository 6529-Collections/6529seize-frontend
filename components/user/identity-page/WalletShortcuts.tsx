"use client";

import ButtonLink from "@/components/utils/button/ButtonLink";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";

const SHORTCUT_CLASS =
  "tw-h-auto tw-min-h-10 tw-min-w-0 tw-max-w-full tw-flex-auto !tw-whitespace-normal tw-px-1 tw-py-1 min-[360px]:tw-px-2.5 tw-text-center tw-text-sm [overflow-wrap:anywhere] sm:tw-flex-initial sm:tw-px-4";

/** Send, Claim and "Ask for $fake6529": shortcuts into the Transactions page. */
export default function WalletShortcuts() {
  const locale = useBrowserLocale();
  if (!isTransactionsPageOn()) {
    return null;
  }
  return (
    <nav
      aria-label={t(locale, "identityPage.wallets.shortcutsLabel")}
      className="tw-flex tw-w-full tw-flex-wrap tw-gap-2 sm:tw-w-auto"
      data-wallet-shortcuts=""
    >
      <ButtonLink
        href="/transactions/send"
        variant="primary"
        size={null}
        className={SHORTCUT_CLASS}
      >
        {t(locale, "identityPage.wallets.send")}
      </ButtonLink>
      <ButtonLink
        href="/transactions/claim"
        variant="secondary"
        size={null}
        className={SHORTCUT_CLASS}
      >
        {t(locale, "identityPage.wallets.claim")}
      </ButtonLink>
      <ButtonLink
        href="/transactions/ask"
        variant="secondary"
        size={null}
        className={SHORTCUT_CLASS}
      >
        {t(locale, "identityPage.wallets.ask")}
      </ButtonLink>
    </nav>
  );
}
