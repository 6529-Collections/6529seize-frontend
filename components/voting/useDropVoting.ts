import { useVotingModalState } from "@/components/voting/useVotingModalState";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";

export function useDropVoting(
  drop: ExtendedDrop,
  isVotingClosed: boolean,
  isVotingControlsLocked: boolean
) {
  const { canDelete, canShowVote, isWinner, voteState } =
    useDropInteractionRules(drop);
  const paused = voteState === DropVoteState.PAUSED;
  const isLocked = isVotingClosed || isVotingControlsLocked || paused;
  const modal = useVotingModalState(isLocked);

  // The wave lock includes pauses. Keep the disabled action visible during a pause.
  return {
    canDelete,
    isLocked,
    isWinner,
    canShowVotingAction:
      canShowVote && !isVotingClosed && (!isVotingControlsLocked || paused),
    isVotingOpen: modal.isOpen,
    openVoting: modal.open,
    closeVoting: modal.close,
  };
}
