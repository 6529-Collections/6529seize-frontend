import React from "react";
import DropLargestVote from "@/components/waves/drop/DropLargestVote";
import ApprovalDropVoteSummary from "@/components/waves/drops/ApprovalDropVoteSummary";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { formatVoteNumber } from "@/components/waves/utils/formatVoteNumber";
import DropVoteProgressing from "@/components/drops/view/utils/DropVoteProgressing";
import ParticipationDropVoteDetailsTrigger from "@/components/waves/drops/participation/ratings/ParticipationDropVoteDetailsTrigger";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface WaveLeaderboardDropRatersProps {
  readonly drop: ExtendedDrop;
  readonly winningThreshold?: number | null | undefined;
  readonly winningThresholdMinDurationMs?: number | null | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly showUserVote?: boolean;
  readonly emphasizeCurrent?: boolean | undefined;
}

export const WaveLeaderboardDropRaters: React.FC<
  WaveLeaderboardDropRatersProps
> = ({
  drop,
  winningThreshold,
  winningThresholdMinDurationMs,
  isVotingClosed = false,
  emphasizeCurrent = false,
  showUserVote = true,
}) => {
  const locale = useBrowserLocale();
  const displayWinningThreshold =
    typeof winningThreshold === "number" &&
    Number.isFinite(winningThreshold) &&
    winningThreshold > 0
      ? winningThreshold
      : null;
  const hasWinningThreshold = displayWinningThreshold !== null;

  if (hasWinningThreshold) {
    return (
      <ApprovalDropVoteSummary
        drop={drop}
        winningThreshold={displayWinningThreshold}
        winningThresholdMinDurationMs={winningThresholdMinDurationMs}
        isVotingClosed={isVotingClosed}
        variant="leaderboard"
        showUserVote={showUserVote}
        emphasizeCurrent={emphasizeCurrent}
      />
    );
  }

  const totalVote = drop.rating;
  const userVote = drop.context_profile_context?.rating ?? 0;
  const votingLabel = WAVE_VOTING_LABELS[drop.wave.voting_credit_type];
  const totalVoteClass = totalVote < 0 ? "tw-text-rose-400" : "tw-text-iron-50";
  const userVoteClass = userVote < 0 ? "tw-text-rose-400" : "tw-text-iron-50";
  const hasUserVoted = userVote !== 0;

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2 sm:tw-justify-end">
      <div className="tw-flex tw-items-center tw-gap-x-2 tw-text-sm tw-leading-5">
        <div className="tw-relative tw-inline-flex tw-items-center tw-gap-x-1.5">
          <span className={`tw-font-medium ${totalVoteClass}`}>
            {formatVoteNumber(locale, totalVote)}
          </span>
          <DropVoteProgressing
            current={drop.rating}
            projected={drop.rating_prediction}
            compact
          />
        </div>
        <span className="tw-whitespace-nowrap tw-font-normal tw-text-iron-400">
          {votingLabel} {t(locale, "waves.myVotes.total")}
        </span>
      </div>

      <div className="tw-flex tw-items-center tw-gap-2 tw-whitespace-nowrap tw-text-sm tw-leading-5">
        <ParticipationDropVoteDetailsTrigger drop={drop} emphasizeLabel />
      </div>

      {showUserVote && hasUserVoted && (
        <div className="tw-flex tw-items-center tw-gap-1.5 tw-text-sm tw-leading-5">
          <span className="tw-whitespace-nowrap">
            <span className="tw-font-normal tw-text-iron-400">
              {t(locale, "waves.myVotes.yourVotes")}:{" "}
            </span>
            <span className={`tw-font-medium ${userVoteClass}`}>
              {formatVoteNumber(locale, userVote)} {votingLabel}
            </span>
          </span>
        </div>
      )}
      <DropLargestVote drop={drop} className="tw-w-full" />
    </div>
  );
};
