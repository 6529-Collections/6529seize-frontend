"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  useWaveDropsLeaderboard,
  WaveDropsLeaderboardSort,
} from "@/hooks/useWaveDropsLeaderboard";
import MyStreamWaveMyVote from "./MyStreamWaveMyVote";
import { useLayout } from "../layout/LayoutContext";
import { WaveLeaderboardLoadingBar } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoadingBar";
import { useIntersectionObserver } from "@/hooks/useIntersectionObserver";
import MyStreamWaveMyVotesReset from "./MyStreamWaveMyVotesReset";
import { useApprovalWaveStatus } from "@/hooks/waves/useApprovalWaveStatus";
import PrivilegedDropCreator, {
  DropMode,
} from "@/components/waves/PrivilegedDropCreator";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import { getVoteRationaleReplyMarkdown } from "@/helpers/waves/vote-rationale.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { useAuth } from "@/components/auth/Auth";
import { usePublicProfileModerationStatus } from "@/hooks/content-moderation/usePublicProfileModerationStatus";

interface MyStreamWaveMyVotesProps {
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

interface VoteRationaleReplyState {
  readonly drop: ExtendedDrop;
  readonly partId: number;
  readonly markdown: string;
  readonly markdownKey: string;
}

const MyStreamWaveMyVotes: React.FC<MyStreamWaveMyVotesProps> = ({
  wave,
  onDropClick,
}) => {
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  // Share the creator's cached posting check instead of starting it on click.
  usePublicProfileModerationStatus(connectedProfile?.id);
  const { isApp } = useDeviceInfo();
  const mobileViewport = useIsMobileLayoutViewport();
  const mobile = isApp || mobileViewport;
  const [selectionMode, setSelectionMode] = useState(false);
  const isSelecting = selectionMode;
  const [isResettingVotes, setIsResettingVotes] = useState(false);
  const { drops, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage } =
    useWaveDropsLeaderboard({
      waveId: wave.id,
      sort: WaveDropsLeaderboardSort.MY_REALTIME_VOTE,
      enabled: !isResettingVotes,
    });
  const { isVotingControlsLocked, winningThreshold } = useApprovalWaveStatus({
    wave,
  });

  const { myVotesViewStyle } = useLayout();
  const creditScope =
    (wave as Partial<ApiWave>).voting?.credit_scope ?? ApiWaveCreditScope.Wave;

  const [checkedDrops, setCheckedDrops] = useState<Set<string>>(
    new Set<string>()
  );
  const [voteRationaleReply, setVoteRationaleReply] =
    useState<VoteRationaleReplyState | null>(null);
  const voteRationaleReplyCounterRef = useRef(0);

  const sharedAvailableVotes = useMemo(() => {
    const dropWithContext = drops.find((drop) => drop.context_profile_context);
    if (!dropWithContext) {
      return null;
    }

    const currentVoteValue =
      dropWithContext.context_profile_context?.rating ?? 0;
    const maxRating = dropWithContext.context_profile_context?.max_rating;

    if (typeof maxRating !== "number") {
      return null;
    }

    return Math.max(0, maxRating - currentVoteValue);
  }, [drops]);

  // Check if all items are selected
  const allItemsSelected = useMemo(() => {
    if (isVotingControlsLocked) {
      return false;
    }

    return !!drops.length && drops.every((drop) => checkedDrops.has(drop.id));
  }, [drops, checkedDrops, isVotingControlsLocked]);

  const handleToggleCheck = (dropId: string) => {
    if (isVotingControlsLocked) {
      return;
    }

    setCheckedDrops((prev) => {
      const next = new Set(prev);
      if (next.has(dropId)) {
        next.delete(dropId);
      } else {
        next.add(dropId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (isVotingControlsLocked) {
      return;
    }

    setSelectionMode(true);
    if (allItemsSelected) {
      setCheckedDrops(new Set<string>());
    } else {
      setCheckedDrops(new Set(drops.map((drop) => drop.id)));
    }
  };

  const removeSelected = (dropId: string) => {
    setCheckedDrops((prev) => {
      const next = new Set(prev);
      next.delete(dropId);
      return next;
    });
  };

  const closeVoteRationaleReply = useCallback(() => {
    setVoteRationaleReply(null);
  }, []);

  const handleExplainVote = useCallback(
    (drop: ExtendedDrop, voteTotal: number, voteChange: number) => {
      const partId = drop.parts.at(0)?.part_id;
      if (partId === undefined) {
        return;
      }

      voteRationaleReplyCounterRef.current += 1;
      setVoteRationaleReply({
        drop,
        partId,
        markdown: getVoteRationaleReplyMarkdown({
          voteTotal,
          voteChange,
          locale,
        }),
        markdownKey: `${drop.id}:${voteRationaleReplyCounterRef.current}`,
      });
    },
    [locale]
  );

  const intersectionElementRef = useIntersectionObserver(() => {
    if (hasNextPage && !isFetching && !isFetchingNextPage) {
      void fetchNextPage();
    }
  });

  return (
    <div
      className="tw-space-y-4 tw-overflow-y-auto tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300 lg:tw-space-y-6"
      style={myVotesViewStyle}
    >
      {drops.length === 0 && !isFetching ? (
        <div className="tw-mt-10 tw-px-2 sm:tw-px-4">
          <p className="tw-text-left tw-text-sm tw-italic tw-text-iron-500">
            {t(locale, "waves.myVotes.empty")}
          </p>
        </div>
      ) : (
        <div className={mobile ? undefined : "tw-mt-4"}>
          {!isVotingControlsLocked && (
            <MyStreamWaveMyVotesReset
              mobile={mobile}
              isSelecting={isSelecting}
              onToggleSelection={() => {
                setSelectionMode(mobile && !selectionMode);
                setCheckedDrops(new Set());
              }}
              waveId={wave.id}
              haveDrops={!!drops.length}
              availableVotes={
                creditScope === ApiWaveCreditScope.Wave
                  ? sharedAvailableVotes
                  : null
              }
              selected={checkedDrops}
              allItemsSelected={allItemsSelected}
              isVotingClosed={isVotingControlsLocked}
              onToggleSelectAll={handleToggleSelectAll}
              removeSelected={removeSelected}
              onResettingChange={setIsResettingVotes}
              findDrop={(dropId) => drops.find((drop) => drop.id === dropId)}
            />
          )}
          <div>
            {drops.map((drop) => (
              <div
                key={drop.id}
                className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-800"
              >
                <MyStreamWaveMyVote
                  mobile={mobile}
                  isSelecting={isSelecting}
                  onEnterSelection={() => {
                    setSelectionMode(true);
                    setCheckedDrops((current) => new Set(current).add(drop.id));
                  }}
                  drop={drop}
                  onDropClick={onDropClick}
                  onExplainVote={
                    drop.wave.authenticated_user_eligible_to_chat === true &&
                    drop.parts.at(0)?.part_id !== undefined
                      ? handleExplainVote
                      : undefined
                  }
                  isChecked={
                    !isVotingControlsLocked && checkedDrops.has(drop.id)
                  }
                  isResetting={isResettingVotes}
                  isVotingClosed={isVotingControlsLocked}
                  winningThreshold={winningThreshold}
                  onToggleCheck={handleToggleCheck}
                />
                {voteRationaleReply?.drop.id === drop.id && (
                  <div className="tw-mx-2 tw-mb-6 tw-mt-4 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-iron-950 tw-px-4 tw-py-3 sm:tw-mx-4">
                    <p className="tw-mb-3 tw-mt-0 tw-text-xs tw-leading-5 tw-text-iron-400">
                      {t(locale, "waves.voteRationale.savedDescription")}
                    </p>
                    <PrivilegedDropCreator
                      activeDrop={{
                        action: ActiveDropAction.REPLY,
                        drop: voteRationaleReply.drop,
                        partId: voteRationaleReply.partId,
                      }}
                      onCancelReplyQuote={closeVoteRationaleReply}
                      onDropAddedToQueue={closeVoteRationaleReply}
                      wave={wave}
                      dropId={null}
                      fixedDropMode={DropMode.CHAT}
                      focusOnInitialActiveDrop
                      initialMarkdown={voteRationaleReply.markdown}
                      initialMarkdownKey={voteRationaleReply.markdownKey}
                    />
                  </div>
                )}
              </div>
            ))}
            {isFetchingNextPage && <WaveLeaderboardLoadingBar />}
            <div ref={intersectionElementRef}></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyStreamWaveMyVotes;
