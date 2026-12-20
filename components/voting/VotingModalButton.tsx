import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import React from "react";
import Button from "@/components/utils/button/Button";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWavesPausedReason } from "@/hooks/useWavesMovePhase";

interface VotingModalButtonProps {
  readonly drop: ExtendedDrop;
  readonly onClick: () => void;
  readonly className?: string | undefined;
  readonly children?: React.ReactNode;
  readonly variant?: "action" | "leaderboardVote" | undefined;
}

const VotingModalButton: React.FC<VotingModalButtonProps> = ({
  drop,
  onClick,
  className,
  children,
  variant = "action",
}) => {
  const locale = useBrowserLocale();

  const { canShowVote, voteState } = useDropInteractionRules(drop);
  const pausedReason = useWavesPausedReason("votes");

  if (!canShowVote) {
    return null;
  }

  const label = (
    <span
      className={
        variant === "leaderboardVote" ? "tw-truncate tw-text-sm" : "tw-truncate"
      }
    >
      {children ?? t(locale, "interface.voteAction")}
    </span>
  );

  if (voteState === DropVoteState.PAUSED && pausedReason) {
    return (
      <span className="tw-inline-flex" title={pausedReason}>
        <Button
          type="button"
          variant={variant}
          size="sm"
          disabled
          className={className}
        >
          {label}
          <span className="tw-sr-only">{pausedReason}</span>
        </Button>
      </span>
    );
  }

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClick();
  };

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={handleClick}
      className={className}
    >
      {label}
    </Button>
  );
};

export default VotingModalButton;
