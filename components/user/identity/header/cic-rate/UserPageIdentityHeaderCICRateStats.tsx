"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import { AuthContext } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { formatNumber } from "@/i18n/format";
import Link from "next/link";
import { useContext, useEffect, useState } from "react";

export default function UserPageIdentityHeaderCICRateStats({
  isTooltip,
  profile,
  minMaxValues,
  heroAvailableCredit,
}: {
  readonly isTooltip: boolean;
  readonly profile: ApiIdentity;
  readonly minMaxValues: {
    readonly min: number;
    readonly max: number;
  };
  readonly heroAvailableCredit: number;
}) {
  const locale = useBrowserLocale();
  const { activeProfileProxy } = useContext(AuthContext);
  const getProxyAvailableCredit = (): number | null => {
    const proxy = activeProfileProxy?.actions.find(
      (action) => action.action_type === ApiProfileProxyActionType.AllocateCic
    );
    if (!proxy) {
      return null;
    }
    return Math.max(0, (proxy.credit_amount ?? 0) - (proxy.credit_spent ?? 0));
  };
  const [proxyAvailableCredit, setProxyAvailableCredit] = useState<
    number | null
  >(getProxyAvailableCredit());

  useEffect(
    () => setProxyAvailableCredit(getProxyAvailableCredit()),
    [activeProfileProxy]
  );

  const getAvailableCredit = (): number => {
    if (!activeProfileProxy) {
      return heroAvailableCredit;
    }
    return Math.abs(heroAvailableCredit) < Math.abs(proxyAvailableCredit ?? 0)
      ? heroAvailableCredit
      : (proxyAvailableCredit ?? 0);
  };

  const [availableCredit, setAvailableCredit] = useState(getAvailableCredit());
  useEffect(
    () => setAvailableCredit(getAvailableCredit()),
    [heroAvailableCredit, proxyAvailableCredit]
  );

  const proxyItem = activeProfileProxy
    ? {
        label: t(locale, "profileDisplay.nic.proxyFor"),
        value: (
          <Link href={`/${activeProfileProxy.created_by.handle}`}>
            {activeProfileProxy.created_by.handle}
          </Link>
        ),
        valueColorClassName: "tw-text-emerald-400",
        labelBreakAll: false,
      }
    : null;

  const valueColorClassName = isTooltip
    ? "tw-text-iron-300"
    : "tw-text-iron-100";

  const creditItem = activeProfileProxy
    ? null
    : {
        label: t(locale, "profileDisplay.nic.availableCredit"),
        value: formatNumber(locale, availableCredit, {
          maximumFractionDigits: 20,
        }),
        valueColorClassName,
        labelBreakAll: false,
      };

  const minMaxItem = activeProfileProxy
    ? null
    : {
        label: t(locale, "profileDisplay.nic.ratingLimit", {
          profile: profile.handle ?? profile.primary_wallet,
        }),
        value: `+/- ${formatNumber(locale, minMaxValues.max, { maximumFractionDigits: 20 })}`,
        valueColorClassName,
        labelBreakAll: true,
      };

  const items = [proxyItem, creditItem, minMaxItem].filter(
    (item): item is NonNullable<typeof item> => item !== null
  );

  if (isTooltip) {
    return (
      <div className="tw-flex tw-flex-col tw-space-y-1.5 tw-text-xs">
        {items.map((item) => (
          <span
            key={item.label}
            className={`tw-block tw-font-normal tw-text-iron-400 ${
              item.labelBreakAll ? "tw-break-all" : ""
            }`}
          >
            <span>
              {/[:：]$/.test(item.label) ? item.label : `${item.label}:`}
            </span>
            <span
              className={`tw-ml-1 tw-font-semibold ${item.valueColorClassName}`}
            >
              {item.value}
            </span>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="tw-space-y-2">
      {items.map((item) => (
        <div
          key={item.label}
          className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-4 tw-gap-y-1"
        >
          <span className="tw-min-w-0 tw-break-words tw-text-xs tw-font-normal tw-text-iron-400">
            {item.label}
          </span>
          <span
            className={`tw-ml-auto tw-whitespace-nowrap tw-text-xs tw-font-medium ${item.valueColorClassName}`}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}
