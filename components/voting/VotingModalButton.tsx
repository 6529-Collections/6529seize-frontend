import type { ReactNode } from "react";
import { useChainVoteStageDetail } from "@/components/chain-waves/ChainStageDetail";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import { formatVoteNumber } from "@/components/waves/utils/formatVoteNumber";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWavesPausedReason } from "@/hooks/useWavesMovePhase";
import {
  getViewerVote,
  hasSavedVote,
  VoteEditorAction,
  type ViewerVote,
} from "./VoteEditorAction";

interface VotingModalButtonProps {
  readonly drop: ExtendedDrop;
  readonly onClick: () => void;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
  readonly variant?: "action" | "leaderboardVote" | "galleryVote" | undefined;
}

function SavedGalleryVoteButton({
  vote,
  children,
  ...props
}: Pick<VotingModalButtonProps, "onClick" | "className" | "children"> & {
  readonly vote: ViewerVote & { readonly dropId: string };
  readonly disabledReason: string | null;
}) {
  const locale = useBrowserLocale();
  const stage = useChainVoteStageDetail(vote.dropId, vote.amount);
  const amount = t(locale, "waves.myVotes.savedAmount", {
    value: formatVoteNumber(locale, vote.amount),
    credit: vote.credit,
  });
  return (
    <CustomTooltip
      content={`${stage ?? t(locale, "waves.myVotes.editVote")} · ${amount}`}
      disabled={Boolean(props.disabledReason)}
    >
      <VoteEditorAction {...props} vote={vote} variant="galleryVote">
        {children ?? `${t(locale, "waves.leaderboard.grid.you")}: ${amount}`}
      </VoteEditorAction>
    </CustomTooltip>
  );
}

export default function VotingModalButton({
  drop,
  variant = "action",
  ...props
}: VotingModalButtonProps) {
  const { canShowVote, voteState } = useDropInteractionRules(drop);
  const pausedReason = useWavesPausedReason("votes");
  if (!canShowVote) return null;

  const vote = getViewerVote(drop);
  const disabledReason =
    voteState === DropVoteState.PAUSED ? pausedReason : null;
  if (variant === "galleryVote" && hasSavedVote(vote)) {
    return (
      <SavedGalleryVoteButton
        {...props}
        vote={vote}
        disabledReason={disabledReason}
      />
    );
  }

  // Participation cards already show the viewer's vote in their ratings row.
  return (
    <VoteEditorAction
      {...props}
      vote={vote}
      variant={variant}
      disabledReason={disabledReason}
    />
  );
}
