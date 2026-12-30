import Button from "@/components/utils/button/Button";
import { COMPACT_ACTION_TOUCH_TARGET_CLASS } from "@/components/utils/button/compactActionButtonStyles";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWavesPausedReason } from "@/hooks/useWavesMovePhase";
import clsx from "clsx";
import { VoteEditorLabel } from "./ViewerVote";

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
  const pausedReason = useWavesPausedReason("votes");
  if (!canShowVote) return null;

  const paused = voteState === DropVoteState.PAUSED;
  const summary = variant === "summaryVote";
  const primary = variant === "primary";
  const size = summary ? "sm" : null;
  const action = (
    <Button
      type="button"
      variant={summary ? "leaderboardVote" : variant}
      size={primary ? "md" : size}
      disabled={paused}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={clsx(
        "tw-min-w-0 tw-max-w-full",
        (summary || primary) && COMPACT_ACTION_TOUCH_TARGET_CLASS,
        !summary &&
          !primary &&
          "tw-min-h-9 tw-px-3 tw-py-1.5 tw-text-xs touch-only:tw-min-h-11",
        className
      )}
    >
      <span
        className={clsx(
          "tw-[overflow-wrap:anywhere] tw-whitespace-normal",
          (summary || variant === "leaderboardVote") && "tw-text-sm",
          variant === "leaderboardVote" &&
            "tw-max-w-[calc(100%+1rem)] tw-shrink-0"
        )}
      >
        <VoteEditorLabel drop={drop} />
      </span>
      {paused && <span className="tw-sr-only">{pausedReason}</span>}
    </Button>
  );
  return paused ? (
    <span
      className="tw-inline-flex tw-max-w-full"
      title={pausedReason ?? undefined}
    >
      {action}
    </span>
  ) : (
    action
  );
}
