"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import PendingDecisionEntries from "@/components/chain-waves/PendingDecisionEntries";
import React, { useCallback } from "react";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useLayout } from "./layout/LayoutContext";
import {
  useWaveDropsLeaderboard,
  WaveDropsLeaderboardSort,
} from "@/hooks/useWaveDropsLeaderboard";
import { useIntersectionObserver } from "@/hooks/useIntersectionObserver";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ParticipationDrop from "@/components/waves/drops/participation/ParticipationDrop";
import { DropLocation } from "@/components/waves/drops/drop.types";
import { WaveLeaderboardLoading } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoading";
import { WaveLeaderboardLoadingBar } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoadingBar";
import { useApprovalWaveStatus } from "@/hooks/waves/useApprovalWaveStatus";
import Button from "@/components/utils/button/Button";

interface MyStreamWaveSubmissionsProps {
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

const MyStreamWaveSubmissions: React.FC<MyStreamWaveSubmissionsProps> = ({
  wave,
  onDropClick,
}) => {
  const locale = useBrowserLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const { leaderboardViewStyle } = useLayout();
  const {
    winningThreshold,
    winningThresholdMinDurationMs,
    isVotingClosed,
    isVotingControlsLocked,
  } = useApprovalWaveStatus({ wave });
  const {
    drops,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetching,
    isFetchingNextPage,
    refetch,
  } = useWaveDropsLeaderboard({
    waveId: wave.id,
    sort: WaveDropsLeaderboardSort.RANK,
  });
  const handleReply = useCallback(() => undefined, []);
  const handleRetry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const openDropById = useCallback(
    (dropId: string) => {
      const params = new URLSearchParams(searchParamsString || "");
      params.set("drop", dropId);
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParamsString]
  );

  const handleQuoteClick = useCallback(
    (drop: ApiDrop) => {
      openDropById(drop.id);
    },
    [openDropById]
  );

  const handleIntersection = useCallback(
    (isIntersecting: boolean) => {
      if (!isIntersecting || !hasNextPage || isFetching || isFetchingNextPage) {
        return;
      }

      Promise.resolve(fetchNextPage()).catch(() => undefined);
    },
    [fetchNextPage, hasNextPage, isFetching, isFetchingNextPage]
  );
  const intersectionElementRef = useIntersectionObserver(handleIntersection);

  let content: React.ReactNode;
  if (isError && drops.length === 0) {
    content = (
      <div className="tw-mt-10 tw-flex tw-flex-col tw-items-center tw-gap-4 tw-text-center">
        <p className="tw-mb-0 tw-text-sm tw-text-iron-300">
          {t(locale, "waves.streamControls.submissions.loadError")}
        </p>
        <Button onClick={handleRetry} variant="tertiary" size="sm">
          {t(locale, "common.tryAgain")}
        </Button>
      </div>
    );
  } else if (isFetching && drops.length === 0) {
    content = <WaveLeaderboardLoading />;
  } else if (drops.length === 0) {
    content = (
      <div className="tw-mt-10">
        <p className="tw-text-center tw-text-sm tw-text-iron-500">
          {t(locale, "competitions.noSubmissions")}
        </p>
      </div>
    );
  } else {
    content = (
      <div className="tw-mt-4 tw-space-y-2">
        {drops.map((drop) => (
          <ParticipationDrop
            key={drop.id}
            drop={drop}
            showWaveInfo={false}
            activeDrop={null}
            showReplyAndQuote={false}
            location={DropLocation.WAVE}
            onReply={handleReply}
            onQuoteClick={handleQuoteClick}
            onDropContentClick={onDropClick}
            winningThreshold={winningThreshold}
            winningThresholdMinDurationMs={winningThresholdMinDurationMs}
            isVotingClosed={isVotingClosed}
            isVotingControlsLocked={isVotingControlsLocked}
          />
        ))}
        {isFetchingNextPage && <WaveLeaderboardLoadingBar />}
        <div ref={intersectionElementRef}></div>
      </div>
    );
  }

  return (
    <div
      className="tw-space-y-4 tw-overflow-y-auto tw-px-2 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300 sm:tw-px-4 lg:tw-space-y-6"
      style={leaderboardViewStyle}
    >
      {wave.chain_id && (
        <PendingDecisionEntries
          waveId={wave.id}
          listed={drops}
          empty={drops.length === 0 ? content : null}
        />
      )}
      {(!wave.chain_id || drops.length > 0) && content}
    </div>
  );
};

export default MyStreamWaveSubmissions;
