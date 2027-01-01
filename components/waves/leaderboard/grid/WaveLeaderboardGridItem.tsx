"use client";

import { useDropVoting } from "@/components/voting/useDropVoting";
import { WaveLeaderboardIdentity } from "@/components/waves/leaderboard/identity/WaveLeaderboardIdentity";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import useIsMobileScreen from "@/hooks/isMobileScreen";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useLongPressInteraction from "@/hooks/useLongPressInteraction";
import { startDropOpen } from "@/utils/monitoring/dropOpenTiming";
import React, { useCallback, useId } from "react";
import type { WaveLeaderboardGridMode } from "./WaveLeaderboardGrid";
import { WaveLeaderboardGridItemCompactFooter } from "./WaveLeaderboardGridItemCompactFooter";
import { WaveLeaderboardGridItemMobileActionsMenu } from "./WaveLeaderboardGridItemMobileActionsMenu";
import { WaveLeaderboardGridItemViewport } from "./WaveLeaderboardGridItemViewport";
import { WaveLeaderboardGridItemVotingModal } from "./WaveLeaderboardGridItemVotingModal";

interface WaveLeaderboardGridItemProps {
  readonly drop: ExtendedDrop;
  readonly mode: WaveLeaderboardGridMode;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly winningThreshold?: number | null | undefined;
  readonly winningThresholdMinDurationMs?: number | null | undefined;
  readonly emphasizeCurrent?: boolean | undefined;
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly onVoteClick?: ((drop: ExtendedDrop) => void) | undefined;
}

export const WaveLeaderboardGridItem: React.FC<
  WaveLeaderboardGridItemProps
> = ({
  drop,
  mode,
  isVotingClosed = false,
  isVotingControlsLocked = false,
  winningThreshold,
  winningThresholdMinDurationMs,
  emphasizeCurrent = false,
  onDropClick,
  onVoteClick,
}) => {
  const isCompactMode = mode === "compact";
  const isContentOnlyMode = mode === "content_only";
  const canOpenDrop = drop.drop_type !== ApiDropType.Chat;
  const isMobileScreen = useIsMobileScreen();
  const { hasTouchScreen } = useDeviceInfo();
  const titleId = useId();
  const { isActive, setIsActive, touchHandlers } = useLongPressInteraction({
    hasTouchScreen,
    preventDefault: false,
  });
  const { canShowVotingAction, isVotingOpen, openVoting, closeVoting } =
    useDropVoting(drop, isVotingClosed, isVotingControlsLocked);
  const canCopyLink = !drop.id.startsWith("temp-");
  const hasDesktopContentOnlyActions = canOpenDrop || canShowVotingAction;
  const hasMobileContentOnlyActions =
    hasDesktopContentOnlyActions || canCopyLink;
  const showDesktopContentOnlyActions =
    isContentOnlyMode && !hasTouchScreen && hasDesktopContentOnlyActions;
  const showMobileContentOnlyActions =
    isContentOnlyMode && hasTouchScreen && hasMobileContentOnlyActions;

  const handleVoteButtonClick = useCallback(() => {
    if (onVoteClick) {
      onVoteClick(drop);
      return;
    }
    openVoting();
  }, [drop, onVoteClick, openVoting]);

  const openDrop = useCallback(() => {
    startDropOpen({
      dropId: drop.id,
      waveId: drop.wave.id,
      source: "leaderboard_grid",
      isMobile: isMobileScreen,
    });
    onDropClick(drop);
  }, [drop, isMobileScreen, onDropClick]);

  return (
    <article
      aria-labelledby={titleId}
      data-testid={`wave-leaderboard-grid-item-${drop.id}`}
      className="tw-group tw-flex tw-h-full tw-min-w-0 tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-0 tw-transition desktop-hover:hover:tw-border-iron-700"
      {...(showMobileContentOnlyActions ? touchHandlers : {})}
    >
      <WaveLeaderboardGridItemViewport
        drop={drop}
        titleId={titleId}
        isCompactMode={isCompactMode}
        isContentOnlyMode={isContentOnlyMode}
        showDesktopContentOnlyActions={showDesktopContentOnlyActions}
        canOpenDrop={canOpenDrop}
        canShowVotingAction={canShowVotingAction}
        onOpenDrop={openDrop}
        onVoteButtonClick={handleVoteButtonClick}
      />

      {isContentOnlyMode && (
        <WaveLeaderboardIdentity
          drop={drop}
          variant="responsive"
          cardVariant="chat"
          className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800/50 tw-bg-iron-950/50 tw-p-3"
          supplementFullWidth
        />
      )}

      {isCompactMode && (
        <WaveLeaderboardGridItemCompactFooter
          drop={drop}
          winningThreshold={winningThreshold}
          winningThresholdMinDurationMs={winningThresholdMinDurationMs}
          emphasizeCurrent={emphasizeCurrent}
          isVotingClosed={isVotingClosed}
          canShowVotingAction={canShowVotingAction}
          onVoteButtonClick={handleVoteButtonClick}
        />
      )}

      {!onVoteClick && (isCompactMode || isContentOnlyMode) && (
        <WaveLeaderboardGridItemVotingModal
          drop={drop}
          isOpen={isVotingOpen}
          isMobileScreen={isMobileScreen}
          onClose={closeVoting}
        />
      )}

      {showMobileContentOnlyActions && (
        <WaveLeaderboardGridItemMobileActionsMenu
          drop={drop}
          isOpen={isActive}
          setIsActive={setIsActive}
          canOpenDrop={canOpenDrop}
          canShowVotingAction={canShowVotingAction}
          onVoteClick={handleVoteButtonClick}
        />
      )}
    </article>
  );
};
