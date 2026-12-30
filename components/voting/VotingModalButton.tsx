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
  type VoteButtonVariant,
} from "./VoteEditorAction";

interface VotingModalButtonProps {
  readonly drop: ExtendedDrop;
  readonly onClick: () => void;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
  readonly variant?: VoteButtonVariant | undefined;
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
  const value = formatVoteNumber(locale, vote.amount);
  const edit = t(locale, "waves.myVotes.editVote");
  const label = t(locale, "waves.voteInsights.voteByName", {
    name: t(locale, "waves.leaderboard.grid.you"),
    vote: value,
    unit: vote.credit,
  });
  return (
    <CustomTooltip
      content={
        <>
          <span className="tw-block">{stage ?? edit}</span>
          <span className="tw-block">
            {t(locale, "waves.myVotes.savedAmount", {
              value,
              credit: vote.credit,
            })}
          </span>
        </>
      }
      disabled={Boolean(props.disabledReason)}
    >
      <VoteEditorAction
        {...props}
        vote={vote}
        variant="galleryVote"
        screenReaderAction={edit}
      >
        {children ?? label}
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

  return (
    <VoteEditorAction
      {...props}
      vote={vote}
      variant={variant}
      disabledReason={disabledReason}
    />
  );
}
