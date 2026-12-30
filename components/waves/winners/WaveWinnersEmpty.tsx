import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import React from "react";
import { TrophyIcon } from "@heroicons/react/24/outline";

export const WaveWinnersEmpty: React.FC = () => {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-items-center tw-justify-center tw-py-16 tw-px-4">
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-4 tw-max-w-xs tw-text-center">
        <TrophyIcon className="tw-size-10 tw-text-iron-600" />
        <div className="tw-space-y-1.5">
          <p className="tw-text-base tw-font-medium tw-text-iron-300">
            {t(locale, "waves.resultsPanel.winners.noneHeading")}
          </p>
          <p className="tw-text-sm tw-text-iron-500">
            {t(locale, "waves.resultsPanel.winners.noneDescription")}
          </p>
        </div>
      </div>
    </div>
  );
};
