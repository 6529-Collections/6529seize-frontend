import { ChainVoteStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { Tooltip } from "react-tooltip";
import clsx from "clsx";
import type { RefObject } from "react";
import { formatNumber } from "@/i18n/format";
import Button from "@/components/utils/button/Button";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface WaveDropVoteSummaryProps {
  readonly drop: ExtendedDrop;
  readonly isWinner: boolean;
  readonly isVotingEnded: boolean;
  readonly canShowVote: boolean;
  readonly onVoteClick: () => void;
  readonly winningThreshold?: number | null | undefined;
  readonly variant?: "card" | "bar";
  readonly summaryRef?: RefObject<HTMLDivElement | null> | undefined;
}

export const WaveDropVoteSummary = ({
  drop,
  isWinner,
  isVotingEnded,
  canShowVote,
  onVoteClick,
  winningThreshold,
  variant = "card",
  summaryRef,
}: WaveDropVoteSummaryProps) => {
  const locale = useBrowserLocale();
  const creditType = WAVE_VOTING_LABELS[drop.wave.voting_credit_type];
  // Main Stage uses title case for the English inline label. Other
  // languages determine where the credit type belongs in the phrase.
  const totalLabel =
    locale === "en-US" || locale === "en-GB"
      ? `${creditType} ${t(locale, "waves.myVotes.total")}`
      : t(locale, "waves.leaderboard.voteSummary.total", { creditType });
  const formatVotes = (value: number) =>
    formatNumber(locale, value, { maximumFractionDigits: 20 });
  const isBar = variant === "bar";
  const progressTooltipId = `drop-vote-progress-${drop.id}${isBar ? "-bar" : ""}`;
  const hasUserVoted =
    drop.context_profile_context?.rating !== undefined &&
    drop.context_profile_context?.rating !== 0;
  const userVote = drop.context_profile_context?.rating ?? 0;
  const isUserVoteNegative = userVote < 0;
  const shouldShowUserVote = (isVotingEnded || isWinner) && hasUserVoted;
  const isApproveVoteSummary =
    typeof winningThreshold === "number" &&
    Number.isFinite(winningThreshold) &&
    winningThreshold > 0;
  const progressVote = isApproveVoteSummary
    ? drop.realtime_rating
    : drop.rating_prediction;
  const progressTooltipLabel = isApproveVoteSummary
    ? t(locale, "waves.myVotes.votesGivenNow")
    : t(locale, "waves.myVotes.projectedAtDecision");

  return (
    <div
      ref={summaryRef}
      className={clsx(
        "tw-items-center tw-gap-2",
        isBar
          ? "tw-flex tw-justify-between"
          : "tw-inline-flex tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-1.5 tw-shadow-2xl tw-transition-transform hover:tw-scale-[1.01] sm:tw-gap-3"
      )}
    >
      <div
        className={clsx(
          "tw-flex tw-cursor-default tw-flex-wrap tw-items-baseline tw-gap-1.5",
          !isBar && "tw-px-4"
        )}
      >
        <span
          data-wave-typography="preserve"
          className="tw-text-sm tw-font-semibold tw-tabular-nums tw-text-white sm:tw-text-base"
        >
          {formatVotes(drop.rating)}
        </span>
        {drop.rating !== progressVote && (
          <>
            <FontAwesomeIcon
              icon={faArrowRight}
              className="tw-size-2.5 tw-flex-shrink-0 tw-text-iron-600"
            />
            <span
              data-wave-typography="preserve"
              className={`tw-cursor-help tw-text-sm tw-font-semibold tw-tabular-nums sm:tw-text-base ${
                drop.rating < progressVote
                  ? "tw-text-emerald-400"
                  : "tw-text-rose-400"
              }`}
              data-tooltip-id={progressTooltipId}
            >
              {formatVotes(progressVote)}
            </span>
            <Tooltip
              id={progressTooltipId}
              place="top"
              offset={8}
              opacity={1}
              style={TOOLTIP_STYLES}
            >
              {progressTooltipLabel}: {formatVotes(progressVote)}
            </Tooltip>
          </>
        )}
        <span className="tw-whitespace-nowrap tw-text-sm tw-font-normal tw-text-iron-500 sm:tw-text-base">
          {totalLabel}
        </span>
      </div>

      {shouldShowUserVote && (
        <div className="tw-flex tw-items-baseline tw-gap-1 tw-border-y-0 tw-border-l tw-border-r-0 tw-border-solid tw-border-white/5 tw-px-4">
          <span className="tw-text-sm tw-font-normal tw-text-iron-500 sm:tw-text-base">
            {t(locale, "waves.myVotes.yourVotes")}:
          </span>
          <span
            className={`tw-text-sm tw-font-semibold sm:tw-text-base ${
              isUserVoteNegative ? "tw-text-rose-500" : "tw-text-emerald-500"
            }`}
          >
            <ChainVoteStageDetail dropId={drop.id} amount={userVote}>
              {isUserVoteNegative && "-"}
              {formatVotes(Math.abs(userVote))}
            </ChainVoteStageDetail>
          </span>
          <span className="tw-text-sm tw-font-normal tw-text-iron-500 sm:tw-text-base">
            {WAVE_VOTING_LABELS[drop.wave.voting_credit_type]}
          </span>
        </div>
      )}

      {canShowVote && (
        <Button
          type="button"
          onClick={onVoteClick}
          variant="primary"
          size="md"
          className={isBar ? "tw-min-h-11 tw-shrink-0" : undefined}
        >
          {t(locale, "waves.myVotes.vote")}
        </Button>
      )}
    </div>
  );
};
