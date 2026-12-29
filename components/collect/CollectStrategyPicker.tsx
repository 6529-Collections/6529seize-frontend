"use client";

import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import type { CollectAcquisitionStrategy } from "./collect.types";

const STRATEGIES: readonly CollectAcquisitionStrategy[] = [
  "buy",
  "match_bid",
  "improve_bid",
  "discount_ask",
  "blended",
];

export default function CollectStrategyPicker({
  value,
  locale,
  onChange,
}: {
  readonly value: CollectAcquisitionStrategy;
  readonly locale: SupportedLocale;
  readonly onChange: (strategy: CollectAcquisitionStrategy) => void;
}) {
  return (
    <div
      role="group"
      aria-label={t(locale, "collect.strategy.title")}
      className="tw-my-5 tw-space-y-3"
    >
      <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-200">
        {t(locale, "collect.strategy.title")}
      </p>
      <div className="[&_button[role=tab]]:tw-min-h-11">
        <CommonTabs
          variant="filter"
          filterLabel={t(locale, "collect.strategy.title")}
          items={STRATEGIES.map((item) => ({
            key: item,
            value: item,
            label: t(locale, `collect.strategy.${item}`),
          }))}
          activeItem={value}
          setSelected={onChange}
        />
      </div>
      <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
        {t(locale, `collect.strategy.help.${value}`)}
      </p>
    </div>
  );
}
