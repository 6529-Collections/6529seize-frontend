import type { FC } from "react";
import type { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { getWaveVoteScopeMaxLabel } from "@/helpers/waves/waves.constants";

interface SingleWaveDropVoteStatsProps {
  readonly currentRating: number;
  readonly maxRating: number;
  readonly label: string;
  readonly creditScope?: ApiWaveCreditScope | null | undefined;
  readonly showCurrentRating?: boolean | undefined;
  readonly showMaxRating?: boolean | undefined;
  readonly subtle?: boolean | undefined;
  readonly className?: string | undefined;
}

const SUBTLE_TEXT_CLASS = "tw-text-iron-400";

export const SingleWaveDropVoteStats: FC<SingleWaveDropVoteStatsProps> = ({
  currentRating,
  maxRating,
  label,
  creditScope,
  showCurrentRating = true,
  showMaxRating = true,
  subtle = false,
  className = "",
}) => {
  const locale = useBrowserLocale();
  const maxLabel = getWaveVoteScopeMaxLabel(creditScope, locale);
  const labelClassName = subtle ? SUBTLE_TEXT_CLASS : "tw-text-iron-350";
  const currentRatingClassName = subtle
    ? SUBTLE_TEXT_CLASS
    : "tw-text-iron-300";
  const currentRatingLabelClassName = subtle
    ? currentRatingClassName
    : "tw-text-iron-500";
  const maxSymbolClassName = subtle ? SUBTLE_TEXT_CLASS : "tw-text-iron-500";
  const maxRatingClassName = subtle ? SUBTLE_TEXT_CLASS : "tw-text-iron-200";

  return (
    <div
      className={`tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-0.5 tw-text-[11px] ${labelClassName} ${className}`}
    >
      {showCurrentRating && (
        <div className="tw-flex tw-items-center tw-gap-1 tw-whitespace-nowrap">
          {t(locale, "waves.myVotes.yourVotes")}:{" "}
          <span className={currentRatingClassName}>
            {formatNumber(locale, currentRating, {
              maximumFractionDigits: 20,
            })}{" "}
          </span>
          <span className={currentRatingLabelClassName}>{label}</span>
        </div>
      )}
      {showMaxRating && (
        <div className="tw-flex tw-items-center tw-gap-1 tw-whitespace-nowrap">
          <span>{maxLabel}: </span>
          <div className="tw-flex tw-items-center">
            <span
              className={`tw-mr-1 tw-text-[11px] tw-font-medium tw-leading-none ${maxSymbolClassName}`}
            >
              &plusmn;
            </span>
            <span className={maxRatingClassName}>
              {formatNumber(locale, maxRating, { maximumFractionDigits: 20 })}{" "}
              {label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
