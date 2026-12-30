import type { ReactNode } from "react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWavesPausedReason } from "@/hooks/useWavesMovePhase";
import { getViewerVote, VoteEditorAction } from "./VoteEditorAction";

interface VotingModalButtonProps {
  readonly drop: ExtendedDrop;
  readonly onClick: () => void;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
  readonly variant?: "action" | "leaderboardVote" | undefined;
}

export default function VotingModalButton({
  drop,
  variant = "action",
  ...props
}: VotingModalButtonProps) {
  const { canShowVote, voteState } = useDropInteractionRules(drop);
  const pausedReason = useWavesPausedReason("votes");
  if (!canShowVote) return null;

  // Participation cards already show the viewer's vote in their ratings row.
  return (
    <VoteEditorAction
      {...props}
      vote={getViewerVote(drop)}
      variant={variant}
      showAmount={variant === "leaderboardVote"}
      disabledReason={voteState === DropVoteState.PAUSED ? pausedReason : null}
    />
  );
}
