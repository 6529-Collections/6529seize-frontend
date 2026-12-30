import { ChainVoteStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight } from "@fortawesome/free-solid-svg-icons";
import { Tooltip } from "react-tooltip";
import clsx from "clsx";
import type { ReactNode, RefObject } from "react";
import { formatNumber } from "@/i18n/format";
import Button from "@/components/utils/button/Button";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-thread";
import { t, tRich } from "@/i18n/messages";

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
  const userVote = drop.context_profile_context?.rating ?? 0;
  const hasUserVoted = userVote !== 0;
  const showUserVote =
    hasUserVoted && (canShowVote || isVotingEnded || isWinner);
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
        "tw-max-w-full tw-flex-wrap tw-items-center tw-gap-2",
        isBar
          ? "tw-flex tw-justify-between"
          : "tw-inline-flex tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-1.5 tw-shadow-2xl tw-transition-transform hover:tw-scale-[1.01] sm:tw-gap-3"
      )}
    >
      <div
        className={clsx(
          "tw-[overflow-wrap:anywhere] tw-flex tw-min-w-0 tw-cursor-default tw-flex-wrap tw-items-baseline tw-gap-1.5",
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
        <span className="tw-text-sm tw-font-normal tw-text-iron-400 sm:tw-text-base">
          {totalLabel}
        </span>
      </div>

      {(showUserVote || canShowVote) && (
        <div className="tw-flex tw-min-w-0 tw-grow tw-items-center tw-gap-2">
          {showUserVote && (
            <div
              className={clsx(
                "tw-[overflow-wrap:anywhere] tw-min-w-0 tw-text-sm tw-text-iron-300",
                !isBar && "tw-ps-4 sm:tw-pe-2"
              )}
            >
              <span className="tw-block">
                {canShowVote
                  ? t(locale, "competitions.voteValue")
                  : t(locale, "waves.myVotes.yourVotesLabel")}
              </span>
              {tRich<ReactNode>(locale, "waves.myVotes.savedAmount", {
                value: (
                  <span
                    key="value"
                    className={clsx(
                      "tw-font-semibold tw-tabular-nums",
                      userVote < 0 ? "tw-text-rose-400" : "tw-text-emerald-400"
                    )}
                  >
                    <ChainVoteStageDetail dropId={drop.id} amount={userVote}>
                      <bdi>{formatVotes(userVote)}</bdi>
                    </ChainVoteStageDetail>
                  </span>
                ),
                credit: creditType,
              })}
            </div>
          )}
          {canShowVote && (
            <Button
              type="button"
              onClick={onVoteClick}
              variant="primary"
              size={null}
              className={clsx(
                "tw-ms-auto tw-min-h-11 tw-px-3.5 tw-py-2 tw-text-sm",
                hasUserVoted ? "tw-max-w-[60%]" : "tw-max-w-full"
              )}
            >
              <span className="tw-[overflow-wrap:anywhere] tw-whitespace-normal">
                {hasUserVoted
                  ? t(locale, "waves.myVotes.editVote")
                  : t(locale, "waves.myVotes.vote")}
              </span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
