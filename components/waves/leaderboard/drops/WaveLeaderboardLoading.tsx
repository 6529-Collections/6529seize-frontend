import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/submission-discovery";
import { t } from "@/i18n/messages";
import React from "react";

export const WaveLeaderboardLoading: React.FC = () => {
  const locale = useBrowserLocale();
  return (
    <div role="status" className="tw-w-full tw-py-8">
      <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-3">
        <div aria-hidden="true" className="motion-safe:tw-animate-spin">
          <svg
            className="tw-h-8 tw-w-8 tw-text-iron-300"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="tw-opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="tw-opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
        </div>
        <div className="tw-text-sm tw-text-iron-300">
          {t(locale, "waves.leaderboard.loading")}
        </div>
      </div>
    </div>
  );
};
