"use client";

import type { ApiProfileRepRatesState } from "@/entities/IProfile";
import { formatNumberWithCommas } from "@/helpers/Helpers";
import { useMemo } from "react";

export default function UserProfileTooltipTopRep({
  repRates,
}: {
  readonly repRates: ApiProfileRepRatesState | undefined;
}) {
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
      <div className="tw-mb-2 tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-[0.08em] tw-text-iron-500">
        Top Rep
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-1.5">
        {topRepCategories.map((rep) => (
          <div
            key={rep.category}
            className="tw-group/rep-category tw-inline-flex tw-h-7 tw-min-w-0 tw-max-w-full tw-items-center tw-gap-x-1.5 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-bg-white/5 tw-px-[9px] tw-transition-colors tw-duration-200 tw-ease-out desktop-hover:hover:tw-border-white/10 desktop-hover:hover:tw-bg-white/[0.085] motion-reduce:tw-transition-none"
          >
            <span className="tw-min-w-0 tw-max-w-[132px] tw-truncate tw-text-xs tw-font-medium tw-text-iron-100">
              {rep.category}
            </span>
            <span
              className={`tw-shrink-0 tw-whitespace-nowrap tw-text-xs tw-font-medium tw-transition-colors tw-duration-200 motion-reduce:tw-transition-none ${
                rep.rating < 0
                  ? "tw-text-rose-400"
                  : "tw-text-iron-400 desktop-hover:group-hover/rep-category:tw-text-iron-300"
              }`}
            >
              {formatNumberWithCommas(rep.rating)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
