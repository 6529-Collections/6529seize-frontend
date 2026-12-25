import "@/i18n/namespaces/profile-display";
import "@/i18n/namespaces/subscription-rollover";

import { formatAddress } from "@/helpers/Helpers";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export default function SubscriptionAllocationDetails({
  allocation,
  locale,
  compact,
  mintingToday,
}: Readonly<{
  allocation: Readonly<{
    phase: string;
    phasePosition: number;
    phaseSubscriptions: number;
    airdropAddress: string;
    subscribedCount: number;
  }>;
  locale: SupportedLocale;
  compact: boolean;
  mintingToday: boolean;
}>) {
  const phase = `${t(locale, "profileDisplay.profilePhaseLabel")} ${allocation.phase}`;
  const position = t(
    locale,
    "profileDisplay.subscriptionPositionValueOfValue",
    {
      value: formatInteger(locale, allocation.phasePosition),
      value2: formatInteger(locale, allocation.phaseSubscriptions),
    }
  );
  const address = t(locale, "subscriptions.history.redeemedAddress", {
    address: formatAddress(allocation.airdropAddress),
  });
  const count = t(locale, "subscriptions.upcoming.countLabel", {
    count: formatInteger(locale, allocation.subscribedCount),
  });

  if (compact) {
    return (
      <div className="tw-mt-2 tw-pr-2 tw-text-sm tw-text-iron-400">
        {phase} - {position} - {address} - {count}
      </div>
    );
  }

  return (
    <span
      className={`tw-flex tw-flex-wrap tw-gap-x-5 tw-text-meta tw-font-normal tw-tabular-nums ${mintingToday ? "tw-flex-col tw-gap-y-1.5 tw-leading-[19px] md:tw-flex-row md:tw-gap-y-0.5" : "tw-gap-y-1"}`}
    >
      <span>{phase}</span>
      <span>{position}</span>
      <span>{address}</span>
      <span>{count}</span>
    </span>
  );
}
