"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber, selectPluralCategory } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/allowlist-picker";

export function useExclusionPickerLabels(kind: "groups" | "snapshots") {
  const locale = useBrowserLocale();
  const prefix = `allowlist.exclusion.${kind}` as const;
  return {
    label: t(locale, `${prefix}.label`),
    placeholder: t(locale, `${prefix}.placeholder`),
    allSelectedTitle: t(locale, `${prefix}.all`),
    formatSelectedTitle: (count: number) => {
      const plural =
        selectPluralCategory(locale, count) === "one" ? "one" : "other";
      return t(locale, `${prefix}.${plural}`, {
        count: formatNumber(locale, count),
      });
    },
  };
}
