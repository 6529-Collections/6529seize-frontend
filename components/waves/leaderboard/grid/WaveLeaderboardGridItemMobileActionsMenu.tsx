"use client";

import {
  CompactVote,
  getViewerVote,
  SavedVote,
  VoteEditorLabel,
} from "@/components/voting/ViewerVote";
import { DropVoteState } from "@/hooks/drops/types";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWavesPausedReason } from "@/hooks/useWavesMovePhase";
import CommonDropdownItemsMobileWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper";
import ContentModerationDropActions from "@/components/content-moderation/ContentModerationDropActions";
import ReportDropModal from "@/components/content-moderation/ReportDropModal";
import WaveDropMobileMenuCopyLink from "@/components/waves/drops/WaveDropMobileMenuCopyLink";
import WaveDropMobileMenuOpen from "@/components/waves/drops/WaveDropMobileMenuOpen";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import React, { useCallback, useState } from "react";
import { createPortal } from "react-dom";

interface WaveLeaderboardGridItemMobileActionsMenuProps {
  readonly drop: ExtendedDrop;
  readonly isOpen: boolean;
  readonly setIsActive: (isActive: boolean) => void;
  readonly canOpenDrop: boolean;
  readonly canShowVotingAction: boolean;
  readonly onVoteClick: () => void;
}

export const WaveLeaderboardGridItemMobileActionsMenu: React.FC<
  WaveLeaderboardGridItemMobileActionsMenuProps
> = ({
  drop,
  isOpen,
  setIsActive,
  canOpenDrop,
  canShowVotingAction,
  onVoteClick,
}) => {
  const hasVote = getViewerVote(drop).hasVote;
  const reasonId = React.useId();
  const paused =
    useDropInteractionRules(drop).voteState === DropVoteState.PAUSED;
  const pausedReason = useWavesPausedReason("votes");
  const [isReportOpen, setIsReportOpen] = useState(false);
  const handleMobileVoteClick = useCallback(() => {
    setIsActive(false);
    onVoteClick();
  }, [onVoteClick, setIsActive]);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <>
      <CommonDropdownItemsMobileWrapper isOpen={isOpen} setOpen={setIsActive}>
        <div className="tw-grid tw-grid-cols-1 tw-gap-y-2">
          {canOpenDrop && (
            <WaveDropMobileMenuOpen
              drop={drop}
              onOpenChange={() => setIsActive(false)}
            />
          )}
          <WaveDropMobileMenuCopyLink
            drop={drop}
            onCopy={() => setIsActive(false)}
          />
          <ContentModerationDropActions
            drop={drop}
            mobile
            onReport={() => {
              setIsActive(false);
              setIsReportOpen(true);
            }}
          />

          {canShowVotingAction && paused && pausedReason && (
            <span className="tw-px-4 tw-text-sm tw-text-iron-400" id={reasonId}>
              {pausedReason}
            </span>
          )}
          {canShowVotingAction ? (
            <button
              type="button"
              disabled={paused}
              aria-describedby={paused && pausedReason ? reasonId : undefined}
              onClick={handleMobileVoteClick}
              className="tw-flex tw-select-none tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 tw-text-start tw-transition-colors tw-duration-200 active:tw-bg-iron-800 disabled:tw-opacity-50"
            >
              {!hasVote && (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-iron-300"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M12 2.75L14.8379 8.50092L21.1845 9.42395L16.5923 13.8991L17.6765 20.221L12 17.2379L6.32352 20.221L7.4077 13.8991L2.8155 9.42395L9.16215 8.50092L12 2.75Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <span className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-text-base tw-font-semibold tw-text-iron-300 only:tw-ms-9">
                {hasVote ? (
                  <CompactVote drop={drop} />
                ) : (
                  <VoteEditorLabel drop={drop} />
                )}
              </span>
            </button>
          ) : (
            <SavedVote drop={drop} className="tw-px-4 tw-py-2" />
          )}
        </div>
      </CommonDropdownItemsMobileWrapper>
      <ReportDropModal
        drop={drop}
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />
    </>,
    document.body
  );
};
