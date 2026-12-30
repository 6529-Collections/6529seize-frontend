"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

/**
 * The competition preview's loading state: shown while entries load, and
 * while the entries code itself loads on the modal's first open.
 */
export const WaveCompetitionEntriesLoading = () => {
  const locale = useBrowserLocale();

  return (
    <output className="tw-flex tw-h-72 tw-items-center tw-justify-center">
      <span className="tw-flex tw-flex-col tw-items-center tw-gap-4">
        <span className="tw-size-8 tw-animate-spin tw-rounded-full tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-400 motion-reduce:tw-animate-none" />
        <span className="tw-text-sm tw-text-iron-400">
          {t(locale, "waves.competitionBadges.loading")}
        </span>
      </span>
    </output>
  );
};
