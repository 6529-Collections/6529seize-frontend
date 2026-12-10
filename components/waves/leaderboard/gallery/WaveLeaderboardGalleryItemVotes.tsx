import { useHeadStageDetail } from "@/components/chain-waves/ChainStageDetail";
import DropVoteProgressing from "@/components/drops/view/utils/DropVoteProgressing";
import ApprovalDropVoteSummary from "@/components/waves/drops/ApprovalDropVoteSummary";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";

interface WaveLeaderboardGalleryItemVotesProps {
  readonly drop: ExtendedDrop;
  readonly variant?: "default" | "subtle" | undefined;
  readonly winningThreshold?: number | null | undefined;
  readonly winningThresholdMinDurationMs?: number | null | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly emphasizeCurrent?: boolean | undefined;
}

export default function WaveLeaderboardGalleryItemVotes({
  drop,
  variant = "default",
  winningThreshold,
  winningThresholdMinDurationMs,
  isVotingClosed = false,
  emphasizeCurrent = false,
}: WaveLeaderboardGalleryItemVotesProps) {
  const locale = useBrowserLocale();
  // The total sits in markup hidden from assistive tech: a title, not a
  // focusable detail.
  const headStage = useHeadStageDetail(drop.id);
  const displayWinningThreshold =
    typeof winningThreshold === "number" &&
    Number.isFinite(winningThreshold) &&
    winningThreshold > 0
      ? winningThreshold
      : null;
  if (displayWinningThreshold !== null) {
    return (
      <ApprovalDropVoteSummary
        drop={drop}
        winningThreshold={displayWinningThreshold}
        winningThresholdMinDurationMs={winningThresholdMinDurationMs}
        isVotingClosed={isVotingClosed}
        variant="compact"
        showVoters={false}
        showUserVote={false}
        emphasizeCurrent={emphasizeCurrent}
        subtle={variant === "subtle"}
      />
    );
  }

  const current = drop.rating;
  const isPositive = current >= 0;
  const projected = drop.rating_prediction;
  const votingLabel = WAVE_VOTING_LABELS[drop.wave.voting_credit_type];
  const summaryLabel = t(
    locale,
    "waves.leaderboard.grid.voteSummary.standard",
    {
      current: formatInteger(locale, current),
      projected: formatInteger(locale, projected),
      unit: votingLabel,
    }
  );

  const getColorClass = () => {
    if (!isPositive) {
      return "tw-text-rose-400";
    }
    if (variant === "subtle") {
      return "tw-text-iron-200";
    }
    return "tw-text-emerald-500";
  };

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
      <div
        role="group"
        // The stage is said with the summary: the total is hidden from
        // assistive tech, so its title isn't read.
        aria-label={
          headStage === null ? summaryLabel : `${summaryLabel} ${headStage}`
        }
        className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2"
      >
        <div
          aria-hidden="true"
          data-wave-typography="preserve"
          className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-whitespace-nowrap tw-font-semibold"
        >
          <span
            className={`tw-text-xs tw-font-semibold tw-tabular-nums sm:tw-text-sm ${getColorClass()}`}
            title={headStage ?? undefined}
          >
            {formatInteger(locale, current)}
          </span>
          <DropVoteProgressing
            current={current}
            projected={projected}
            projectedLabel={formatInteger(locale, projected)}
            subtle={variant === "subtle"}
            numberFont="sans"
            numberSize="mobile-xs"
            numberWeight="semibold"
          />
        </div>
      </div>
    </div>
  );
}
