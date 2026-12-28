"use client";

import "@/i18n/namespaces/wave-discovery-score";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { selectCountKey } from "@/i18n/count-key";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";

export function ActiveVotesHeader({
  loading,
  count,
}: {
  readonly loading: boolean;
  readonly count: number | undefined;
}) {
  const locale = useBrowserLocale();
  const label =
    count === undefined
      ? t(locale, "waves.discovery.activeVotes")
      : t(
          locale,
          selectCountKey(locale, count, {
            one: "waves.discovery.openVotingWaves.one",
            few: "waves.discovery.openVotingWaves.few",
            other: "waves.discovery.openVotingWaves.other",
          }),
          { count: formatInteger(locale, count) }
        );
  return (
    <>
      {loading ? (
        <div
          aria-hidden="true"
          className="tw-mb-1 tw-mt-3.5 tw-flex tw-h-6 tw-items-center sm:tw-mb-1.5 sm:tw-mt-0 sm:tw-h-8"
        >
          <span className="tw-h-5 tw-w-56 tw-max-w-full tw-rounded tw-bg-iron-900 sm:tw-h-6 sm:tw-w-72" />
        </div>
      ) : (
        <h1 className="tw-mx-0 tw-mb-1 tw-mt-3.5 tw-text-lg tw-font-semibold tw-leading-6 tw-tracking-[-0.035em] tw-text-white max-[350px]:tw-text-[17px] sm:tw-mb-1.5 sm:tw-mt-0 sm:tw-text-2xl sm:tw-leading-8 sm:tw-tracking-[-0.02em]">
          {label}
        </h1>
      )}
      <p className="tw-m-0 tw-mb-2.5 tw-text-sm tw-leading-5 tw-text-iron-400 sm:tw-mb-6">
        {t(locale, "waves.discovery.voteDescription")}
      </p>
    </>
  );
}
