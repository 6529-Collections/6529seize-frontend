"use client";

import PendingDecisionEntries from "@/components/chain-waves/PendingDecisionEntries";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import {
  useWaveDropsLeaderboard,
  WAVE_DROPS_LEADERBOARD_MAX_PAGES,
} from "@/hooks/useWaveDropsLeaderboard";
import React, { useMemo } from "react";
import {
  useLeaderboardLeadingItemCount,
  WaveLeaderboardVirtualizedRows,
} from "../WaveLeaderboardVirtualizedRows";
import {
  useWaveLeaderboardVotingModal,
  WaveLeaderboardVotingModal,
} from "../WaveLeaderboardVotingModal";
import { WaveLeaderboardDrop } from "./WaveLeaderboardDrop";
import { WaveLeaderboardEmptyState } from "./WaveLeaderboardEmptyState";
import { WaveLeaderboardLoading } from "./WaveLeaderboardLoading";
import { useWaveProposalCardPresentation } from "@/hooks/waves/useWaveProposalCardPresentation";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import WaveLeaderboardError from "../WaveLeaderboardError";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

const PROPOSAL_CARD_ROW_ESTIMATE_PX = 360;

interface WaveLeaderboardDropsProps {
  readonly additionalActionOnly?: boolean | undefined;
  readonly wave: ApiWave;
  readonly sort: WaveDropsLeaderboardSort;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly onCreateDrop?: (() => void) | undefined;
  readonly minPrice?: number | undefined;
  readonly maxPrice?: number | undefined;
  readonly priceCurrency?: string | undefined;
  readonly scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

const getDropId = (drop: ExtendedDrop): string => drop.id;

export const WaveLeaderboardDrops: React.FC<WaveLeaderboardDropsProps> = ({
  additionalActionOnly = false,
  wave,
  sort,
  isVotingClosed = false,
  isVotingControlsLocked = false,
  onDropClick,
  onCreateDrop,
  minPrice,
  maxPrice,
  priceCurrency,
  scrollContainerRef,
}) => {
  const locale = useBrowserLocale();
  const {
    drops,
    pageMetadata,
    queryWindowKey,
    fetchNextPage,
    fetchPreviousPage,
    hasNextPage,
    hasPreviousPage,
    isFetching,
    isError,
    isFetchingNextPage,
    isFetchingPreviousPage,
    isFetchNextPageError,
    isFetchPreviousPageError,
    refetch,
  } = useWaveDropsLeaderboard({
    additionalActionOnly,
    waveId: wave.id,
    sort,
    maxPages: WAVE_DROPS_LEADERBOARD_MAX_PAGES,
    minPrice,
    maxPrice,
    priceCurrency,
  });
  const visibleDropIds = useMemo(
    () => new Set(drops.map((drop) => drop.id)),
    [drops]
  );
  const leadingItemCount = useLeaderboardLeadingItemCount({
    pageMetadata,
    visibleItemIds: visibleDropIds,
    windowKey: queryWindowKey,
  });
  const { votingDrop, openVotingModal, closeVotingModal } =
    useWaveLeaderboardVotingModal(drops, scrollContainerRef);
  const contentPresentation = useWaveProposalCardPresentation(wave.id);
  const { isQuorumWave } = useSeizeSettings();
  const usesCompactRows =
    contentPresentation === "proposalCard" || isQuorumWave(wave.id);

  const handleSourceDropDeleted = React.useCallback(() => {
    void refetch();
  }, [refetch]);

  const preview =
    Boolean(wave.chain_id) &&
    !additionalActionOnly &&
    minPrice === undefined &&
    maxPrice === undefined;
  const pending = preview ? (
    <PendingDecisionEntries waveId={wave.id} listed={drops} />
  ) : null;
  if (isFetching && drops.length === 0) {
    const loading = <WaveLeaderboardLoading />;
    return preview ? (
      <PendingDecisionEntries waveId={wave.id} listed={drops} empty={loading} />
    ) : (
      loading
    );
  }

  if (drops.length === 0) {
    if (isError) {
      return (
        <WaveLeaderboardError
          onRetry={() => {
            void refetch();
          }}
        />
      );
    }
    const empty = additionalActionOnly ? (
      <output className="tw-block tw-p-6 tw-text-sm tw-font-light tw-text-iron-500">
        {t(locale, "memes.additionalAction.empty")}
      </output>
    ) : (
      <WaveLeaderboardEmptyState onCreateDrop={onCreateDrop} wave={wave} />
    );
    return preview ? (
      <PendingDecisionEntries waveId={wave.id} listed={drops} empty={empty} />
    ) : (
      empty
    );
  }

  return (
    <>
      {pending}
      {isError && !isFetchNextPageError && !isFetchPreviousPageError && (
        <WaveLeaderboardError
          hasEntries
          retrying={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      )}
      <WaveLeaderboardVirtualizedRows
        items={drops}
        getItemId={getDropId}
        leadingItemCount={leadingItemCount}
        windowKey={queryWindowKey}
        layout="list"
        scrollContainerRef={scrollContainerRef}
        fetchNextPage={fetchNextPage}
        fetchPreviousPage={fetchPreviousPage}
        hasNextPage={hasNextPage}
        hasPreviousPage={hasPreviousPage}
        isFetchingNextPage={isFetchingNextPage}
        isFetchingPreviousPage={isFetchingPreviousPage}
        isFetchNextPageError={isFetchNextPageError}
        isFetchPreviousPageError={isFetchPreviousPageError}
        autoLoadNext
        estimatedRowHeight={
          usesCompactRows ? PROPOSAL_CARD_ROW_ESTIMATE_PX : undefined
        }
        measureLoadedRowsAtNaturalHeight
        renderItem={(drop) => (
          <WaveLeaderboardDrop
            drop={drop}
            wave={wave}
            onDropClick={onDropClick}
            onVoteClick={openVotingModal}
            onSourceDropDeleted={handleSourceDropDeleted}
            isVotingClosed={isVotingClosed}
            isVotingControlsLocked={isVotingControlsLocked}
          />
        )}
      />
      <WaveLeaderboardVotingModal
        drop={votingDrop}
        onClose={closeVotingModal}
      />
    </>
  );
};
