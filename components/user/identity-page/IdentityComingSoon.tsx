"use client";

import { getUserProfileTabsMessage } from "@/components/user/layout/user-tabs.messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";

type ComingItem = {
  readonly key: MessageKey;
  readonly tab: Parameters<typeof getUserProfileTabsMessage>[0];
};

/** What the identity page will show next, each with the tab it lands in. */
export function comingItems(transactionsOn: boolean): readonly ComingItem[] {
  return [
    { key: "identityPage.coming.pictures", tab: "user.profile.tabs.identity" },
    { key: "identityPage.coming.shared", tab: "user.profile.tabs.identity" },
    ...(transactionsOn
      ? []
      : [
          {
            key: "identityPage.coming.transactions",
            tab: "user.profile.tabs.wallets",
          } as const,
        ]),
    {
      key: "identityPage.coming.validatingToday",
      tab: "user.profile.tabs.validators",
    },
    {
      key: "identityPage.coming.chainHistory",
      tab: "user.profile.tabs.history",
    },
  ];
}

/** The "Coming soon" list that ends the identity page. */
export default function IdentityComingSoon() {
  const locale = useBrowserLocale();
  const items = comingItems(isTransactionsPageOn());
  return (
    <section
      aria-labelledby="identity-coming-heading"
      className="tw-mt-12 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6"
      data-identity-coming=""
    >
      <h2
        id="identity-coming-heading"
        className="tw-m-0 tw-text-sm tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-400"
      >
        {t(locale, "identityPage.coming.heading")}
      </h2>
      <ul className="tw-m-0 tw-mt-3 tw-list-none tw-space-y-2 tw-p-0">
        {items.map((item) => (
          <li
            key={item.key}
            className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-4 tw-gap-y-1 tw-text-sm tw-text-iron-300"
          >
            <span>{t(locale, item.key)}</span>
            <span className="tw-text-[13px] tw-text-iron-500">
              {getUserProfileTabsMessage(item.tab)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
