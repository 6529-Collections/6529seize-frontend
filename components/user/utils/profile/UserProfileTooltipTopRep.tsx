"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import type { ApiProfileRepRatesState } from "@/entities/IProfile";
import { formatNumber } from "@/i18n/format";
import { useMemo } from "react";
import styles from "./UserProfileTooltip.module.css";

export default function UserProfileTooltipTopRep({
  repRates,
}: {
  readonly repRates: ApiProfileRepRatesState | undefined;
}) {
  const locale = useBrowserLocale();
  const topRepCategories = useMemo(() => {
    const ratingStats = repRates?.rating_stats ?? [];

    if (ratingStats.length === 0) return [];

    return [...ratingStats]
      .sort((a, b) => {
        const magnitudeDifference = Math.abs(b.rating) - Math.abs(a.rating);
        if (magnitudeDifference !== 0) return magnitudeDifference;

        // Keep category ties consistent with the profile API's binary ordering.
        if (a.category < b.category) return -1;
        return a.category > b.category ? 1 : 0;
      })
      .slice(0, 3);
  }, [repRates]);

  if (topRepCategories.length === 0) {
    return null;
  }

  return (
    <div className="tw-mt-3.5">
      <div className={styles["repHeading"]}>
        {t(locale, "profileDisplay.rep.top")}
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-1.5">
        {topRepCategories.map((rep) => (
          <div key={rep.category} className={styles["repTag"]}>
            <span className={styles["repCategory"]}>{rep.category}</span>
            <span
              className={
                rep.rating < 0 ? styles["negativeRep"] : styles["neutralRep"]
              }
            >
              {formatNumber(locale, rep.rating, { maximumFractionDigits: 20 })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
