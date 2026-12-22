import "@/i18n/namespaces/profile-display";
import "@/i18n/namespaces/subscription-rollover";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";

export function ReadOnlySubscriptionStatus({
  subscribed,
}: Readonly<{ subscribed: boolean }>) {
  const locale = useBrowserLocale();
  return (
    <span
      className={`tw-inline-flex tw-items-center tw-whitespace-nowrap tw-text-sm tw-font-normal tw-leading-5 max-md:tw-text-xs max-md:tw-leading-[17px] ${subscribed ? "tw-text-emerald-300" : "tw-text-iron-400"}`}
    >
      {t(
        locale,
        subscribed
          ? "subscriptions.upcoming.subscribed"
          : "subscriptions.upcoming.notSubscribed"
      )}
    </span>
  );
}

export function ReadOnlySubscriptionQuantity({
  title,
  tokenId,
  count,
  requested,
  limit,
}: Readonly<{
  title: string;
  tokenId: number;
  count: number;
  requested: boolean;
  limit: number | undefined;
}>) {
  const locale = useBrowserLocale();
  return (
    <fieldset
      aria-label={t(locale, "subscriptions.upcoming.quantity", {
        title,
        token: formatInteger(locale, tokenId),
      })}
      className="tw-m-0 tw-inline-flex tw-min-w-0 tw-shrink-0 tw-items-center tw-gap-1 tw-whitespace-nowrap tw-border-0 tw-p-0 tw-text-sm tw-font-normal tw-tabular-nums tw-leading-5 max-md:tw-text-xs max-md:tw-leading-[17px]"
    >
      {requested && (
        <span className="tw-text-iron-400">
          {t(locale, "subscriptions.upcoming.requestedQuantity")}{" "}
        </span>
      )}
      <span className="tw-font-normal tw-text-iron-100">
        {formatInteger(locale, count)}
      </span>{" "}
      {limit !== undefined && (
        <span className="tw-text-iron-500">
          / {formatInteger(locale, limit)}
        </span>
      )}
    </fieldset>
  );
}
