import Button from "@/components/utils/button/Button";
import { COMPACT_ACTION_TOUCH_TARGET_CLASS } from "@/components/utils/button/compactActionButtonStyles";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWavesPausedReason } from "@/hooks/useWavesMovePhase";
import clsx from "clsx";
import { useId } from "react";
import { CompactVote, getViewerVote, VoteEditorLabel } from "./ViewerVote";
import { useChainVoteStageDetail } from "@/components/chain-waves/ChainStageDetail";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface VotingModalButtonProps {
  readonly drop: ExtendedDrop;
  readonly onClick: () => void;
  readonly className?: string | undefined;
  readonly variant?: "action" | "leaderboardVote" | "summaryVote" | "primary";
}

export default function VotingModalButton({
  drop,
  onClick,
  className,
  variant = "action",
}: VotingModalButtonProps) {
  const { canShowVote, voteState } = useDropInteractionRules(drop);
  const reasonId = useId();
  const pausedReason = useWavesPausedReason("votes");
  const locale = useBrowserLocale();
  const { amount, hasVote } = getViewerVote(drop);
  const stage = useChainVoteStageDetail(drop.id, amount);
  if (!canShowVote) return null;

  const paused = voteState === DropVoteState.PAUSED;
  const summary = variant === "summaryVote";
  const primary = variant === "primary";
  const compact = !primary && hasVote;
  const size = summary ? "sm" : null;
  const action = (
    <Button
      type="button"
      variant={summary ? "leaderboardVote" : variant}
      size={primary ? "md" : size}
      disabled={paused}
      aria-describedby={paused && pausedReason ? reasonId : undefined}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={clsx(
        "tw-min-w-0 tw-max-w-full",
        (summary || primary) && COMPACT_ACTION_TOUCH_TARGET_CLASS,
        !summary &&
          !primary &&
          "tw-min-h-9 tw-px-3 tw-text-xs touch-only:tw-min-h-11",
        !summary && !primary && (compact ? "tw-py-0" : "tw-py-1.5"),
        className
      )}
    >
      {compact ? (
        <span
          className={clsx(
            "tw-inline-flex tw-min-w-0 tw-max-w-full",
            variant !== "action" && "tw-text-sm"
          )}
        >
          <CompactVote drop={drop} />
        </span>
      ) : (
        <span
          className={clsx(
            "tw-[overflow-wrap:anywhere] tw-min-w-0 tw-whitespace-normal",
            (summary || variant === "leaderboardVote") && "tw-text-sm"
          )}
        >
          <VoteEditorLabel drop={drop} />
        </span>
      )}
    </Button>
  );
  if (compact && !paused) {
    return (
      <CustomTooltip
        content={stage ?? t(locale, "waves.myVotes.editVote")}
        placement="top"
      >
        {action}
      </CustomTooltip>
    );
  }
  if (!paused || !pausedReason) return action;
  return (
    <span
      className={clsx(
        "tw-inline-flex tw-min-w-0 tw-max-w-full tw-flex-col tw-items-end tw-gap-1",
        primary && "tw-ms-auto",
        variant === "leaderboardVote" && "tw-w-full"
      )}
    >
      {action}
      <span
        id={reasonId}
        className="tw-[overflow-wrap:anywhere] tw-max-w-[14rem] tw-whitespace-normal tw-text-end tw-text-xs tw-font-normal tw-text-iron-400"
      >
        {pausedReason}
        {compact && stage && <> {stage}</>}
      </span>
    </span>
  );
}
