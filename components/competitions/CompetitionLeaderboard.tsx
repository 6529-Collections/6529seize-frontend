"use client";
import PendingDecisionEntries from "@/components/chain-waves/PendingDecisionEntries";
import { isCompetitionSubmissionHistory } from "@/helpers/competition-lifecycle.helpers";
import { EntryEditFormOwner } from "@/components/waves/memes/submission/edit/EntryEditFormOwner";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";

import type { ApiCompetitionEntryContext } from "@/generated/models/ApiCompetitionEntryContext";
import type { ApiCompetitionLeaderboardEntry } from "@/generated/models/ApiCompetitionLeaderboardEntry";
import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { isCompetitionAccessError } from "@/helpers/competition.helpers";
import { useCompetition } from "@/contexts/CompetitionContext";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { useCompetitionResource } from "@/hooks/competitions/useCompetitionQueries";
import { useCompetitionEntryDrops } from "@/hooks/competitions/useCompetitionEntryDrops";
import { useCompetitionDropNavigation } from "@/hooks/competitions/useCompetitionDropNavigation";
import { competitionPresentationWave } from "@/helpers/competition-presentation.helpers";
import { WaveLeaderboardHeader } from "@/components/waves/leaderboard/header/WaveleaderboardHeader";
import { WaveLeaderboardTime } from "@/components/waves/leaderboard/WaveLeaderboardTime";
import { useWaveLeaderboardRendererSet } from "@/components/waves/leaderboard/leaderboardRendererRegistry";
import { WaveLeaderboardGalleryItem } from "@/components/waves/leaderboard/gallery/WaveLeaderboardGalleryItem";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";
import { WaveLeaderboardGridItem } from "@/components/waves/leaderboard/grid/WaveLeaderboardGridItem";
import WaveApprovalStatusBar from "@/components/waves/approval/WaveApprovalStatusBar";
import {
  isLeaderboardViewMode,
  type LeaderboardViewMode,
} from "@/components/waves/leaderboard/types";
import useLocalPreference from "@/hooks/useLocalPreference";
import { getWaveLeaderboardSortItems } from "@/components/waves/leaderboard/header/WaveleaderboardSort";
import { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import { CompetitionState } from "./CompetitionState";
import { WaveLeaderboardVirtualizedRows } from "@/components/waves/leaderboard/WaveLeaderboardVirtualizedRows";
import { Time } from "@/helpers/time";
import CompetitionMySubmissions from "./CompetitionMySubmissions";
import WaveLeaderboardError from "@/components/waves/leaderboard/WaveLeaderboardError";
import { useAuth } from "@/components/auth/Auth";
import { MobileLeaderboardCreateButton } from "@/components/waves/leaderboard/header/WaveLeaderboardHeaderAuxiliary";
import { getWaveDropEligibility } from "@/components/waves/leaderboard/dropEligibility";
import { resolveWaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import { useWaveSubmissionButtonLabel } from "@/hooks/waves/useWaveMetadata";
import { useWave } from "@/hooks/useWave";

const sorts: Partial<Record<WaveDropsLeaderboardSort, string>> = {
  RANK: "rating",
  REALTIME_VOTE: "real_time_rating",
  RATING_PREDICTION: "decision_rating",
  TREND: "trend",
  CREATED_AT: "submitted_at",
  PRICE: "price",
};

function CompetitionLeaderboardEntry({
  entry,
  viewMode,
  sort,
  position,
  isVotingClosed,
  contextCard,
  updatedAt,
}: {
  readonly entry: ApiCompetitionLeaderboardEntry;
  readonly contextCard: ApiCompetitionEntryContext | undefined;
  readonly updatedAt: number;
  readonly viewMode: LeaderboardViewMode;
  readonly sort: WaveDropsLeaderboardSort;
  readonly position: number;
  readonly isVotingClosed: boolean;
}) {
  const { wave, competition } = useCompetition();
  const references = useMemo(
    () => [{ entryId: entry.entry_id, dropId: entry.drop_id }],
    [entry.entry_id, entry.drop_id]
  );
  const cards = useMemo(
    () => ({ contexts: contextCard ? [contextCard] : [], updatedAt }),
    [contextCard, updatedAt]
  );
  const [dropQuery] = useCompetitionEntryDrops(references, cards);
  const { LeaderboardDrop } = useWaveLeaderboardRendererSet(
    wave.id,
    competition.capabilities
  );
  // Votes move to the 6529 Network: the vote action locks with the rest.
  const votesPaused = useWavesWritesPaused("votes");
  const onDropClick = useCompetitionDropNavigation();
  const presentation = useMemo(
    () => competitionPresentationWave(wave, competition),
    [wave, competition]
  );
  if (!dropQuery || dropQuery.isPending)
    return (
      <div
        aria-busy="true"
        className={
          viewMode === "list" ? "tw-min-h-[560px]" : "tw-min-h-[520px]"
        }
      >
        <div
          aria-hidden="true"
          className="tw-h-[480px] tw-animate-pulse tw-rounded-xl tw-bg-iron-900 motion-reduce:tw-animate-none"
        />
      </div>
    );
  if (
    dropQuery.isError &&
    (!dropQuery.data || isCompetitionAccessError(dropQuery.error))
  )
    return <CompetitionState error retry={() => void dropQuery.refetch()} />;
  if (!dropQuery.data) return null;
  const drop = dropQuery.data.drop;
  const props = {
    drop:
      sort === WaveDropsLeaderboardSort.RATING_PREDICTION &&
      !drop.winning_context
        ? { ...drop, rank: position }
        : drop,
    onDropClick,
    onDropContentClick: onDropClick,
    winningThreshold:
      competition.type === ApiCompetitionType.Approve
        ? competition.winners.winning_min_threshold
        : null,
    winningThresholdMinDurationMs:
      competition.winners.winning_threshold_min_duration_ms,
    isVotingClosed,
    isVotingControlsLocked: !competition.permissions.vote || votesPaused,
  };
  const isMainStage = competition.capabilities.includes(
    ApiCompetitionCapability.MainStage
  );
  const part = drop.parts[0];
  const isImageCard =
    viewMode === "grid" &&
    drop.parts.length === 1 &&
    part?.media.length === 1 &&
    part.media[0]?.mime_type.startsWith("image/") &&
    Boolean(part.media[0].url.trim()) &&
    !part.content?.trim();
  let card;
  if (viewMode === "list")
    card = <LeaderboardDrop {...props} wave={presentation} />;
  else if (isMainStage || isImageCard)
    card = (
      <WaveLeaderboardGalleryItem
        {...props}
        artFocused={viewMode === "grid_content_only"}
        activeSort={sort}
        openFromTitle={!isMainStage}
        wave={isMainStage ? presentation : undefined}
      />
    );
  else
    card = (
      <WaveLeaderboardGridItem
        {...props}
        mode={viewMode === "grid" ? "compact" : "content_only"}
      />
    );
  return (
    <div
      data-competition-entry={entry.entry_id}
      className={viewMode === "list" ? undefined : "tw-h-full"}
    >
      {card}
    </div>
  );
}

export default function CompetitionLeaderboard({
  onCreateDrop,
  scrollContainerRef: providedScrollContainer,
}: {
  readonly onCreateDrop?: (() => void) | undefined;
  readonly scrollContainerRef?: RefObject<HTMLDivElement | null> | undefined;
}) {
  const { competition, wave } = useCompetition();
  const locale = useBrowserLocale();
  const localScrollContainer = useRef<HTMLDivElement>(null);
  const scrollContainerRef = providedScrollContainer ?? localScrollContainer;
  const identity = { waveId: wave.id, competitionId: competition.id };
  const [priceRange, setPriceRange] = useState<{
    minPrice: number | undefined;
    maxPrice: number | undefined;
  }>({ minPrice: undefined, maxPrice: undefined });
  const isCuration = competition.capabilities.includes(
    ApiCompetitionCapability.Curation
  );
  const isMainStage = competition.capabilities.includes(
    ApiCompetitionCapability.MainStage
  );
  const filterScope = `${wave.id}:${competition.id}`;
  const [additionalActionScope, setAdditionalActionScope] = useState<
    string | null
  >(null);
  const additionalActionOnly =
    isMainStage && additionalActionScope === filterScope;
  const [viewMode, setViewMode] = useLocalPreference<LeaderboardViewMode>(
    `competitionViewMode_${wave.id}_${competition.id}`,
    isMainStage ? "grid" : "list",
    isLeaderboardViewMode
  );
  const [sort, setSort] = useLocalPreference<WaveDropsLeaderboardSort>(
    `competitionSortMode_${wave.id}_${competition.id}`,
    WaveDropsLeaderboardSort.RANK,
    (value) =>
      getWaveLeaderboardSortItems({
        isApproveWave: competition.type === ApiCompetitionType.Approve,
        isCurationWave: isCuration,
        timeLockMs: competition.decisions.time_lock_ms,
      }).some((item) => item.value === value)
  );
  const query = useCompetitionResource(identity, "leaderboard", {
    include: "cards",
    ...(additionalActionOnly ? { is_additional_action_promised: "true" } : {}),
    sort: sorts[sort] ?? "rating",
    ...(sort === WaveDropsLeaderboardSort.PRICE ? { direction: "ASC" } : {}),
    ...(isCuration && priceRange.minPrice !== undefined
      ? { min_price: String(priceRange.minPrice) }
      : {}),
    ...(isCuration && priceRange.maxPrice !== undefined
      ? { max_price: String(priceRange.maxPrice) }
      : {}),
    ...(isCuration &&
    (sort === WaveDropsLeaderboardSort.PRICE ||
      priceRange.minPrice !== undefined ||
      priceRange.maxPrice !== undefined)
      ? { price_currency: "ETH" }
      : {}),
  });
  const entries =
    query.data?.pages
      .flatMap((page) => page.data)
      .map((entry, index) => ({ ...entry, position: index + 1 })) ?? [];
  const presentation = useMemo(
    () => competitionPresentationWave(wave, competition),
    [wave, competition]
  );
  const isApprove = competition.type === ApiCompetitionType.Approve;
  const { connectedProfile, activeProfileProxy } = useAuth();
  const { isMemesWave, isCurationWave, isQuorumWave, participation } =
    useWave(presentation);
  const { canCreateDrop } = getWaveDropEligibility({
    isLoggedIn: Boolean(connectedProfile?.handle),
    isProxy: Boolean(activeProfileProxy),
    isCurationWave,
    participation,
  });
  const mobileCreateAction =
    isApprove && !isMainStage && canCreateDrop ? onCreateDrop : undefined;
  const createLabel = useWaveSubmissionButtonLabel({
    enabled: Boolean(mobileCreateAction),
    submissionExperience: resolveWaveSubmissionExperience({
      isMemesWave,
      isCurationWave,
      isQuorumWave,
      submissionStrategy: presentation.participation.submission_strategy,
    }),
    waveId: wave.id,
  });
  const winners = useCompetitionResource(
    identity,
    "winners",
    { limit: "100" },
    isApprove
  );
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isError } = winners;
  useEffect(() => {
    if (isApprove && hasNextPage && !isFetchingNextPage && !isError)
      void fetchNextPage();
  }, [isApprove, hasNextPage, isFetchingNextPage, fetchNextPage, isError]);
  const approvedCount =
    winners.data?.pages.reduce((count, page) => count + page.data.length, 0) ??
    null;
  const end = competition.voting.ends_at;
  const maxReached =
    competition.winners.max_winners !== null &&
    approvedCount !== null &&
    approvedCount >= competition.winners.max_winners;
  const ended =
    (end !== null && end <= Time.currentMillis()) ||
    competition.lifecycle !== ApiCompetitionLifecycle.Published;
  let closeStatus: "max_reached" | "ended" | null = null;
  if (ended) closeStatus = "ended";
  if (maxReached) closeStatus = "max_reached";
  let layout: "list" | "gallery" | "grid" = "list";
  if (viewMode !== "list") layout = isMainStage ? "gallery" : "grid";
  let emptyState = <CompetitionState empty />;
  if (additionalActionOnly) {
    emptyState = (
      <output className="tw-block tw-p-6 tw-text-sm tw-font-light tw-text-iron-500">
        {t(locale, "memes.additionalAction.empty")}
      </output>
    );
  } else if (isCompetitionSubmissionHistory(competition)) {
    emptyState = (
      <output className="tw-block tw-p-6 tw-text-sm tw-font-light tw-text-iron-500">
        {t(locale, "competitions.noSubmissions")}
      </output>
    );
  }
  let content;
  if (query.isPending) content = <CompetitionState />;
  else if (query.isError && !entries.length) {
    content = (
      <WaveLeaderboardError
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  } else {
    content = (
      <>
        {query.isError && (
          <WaveLeaderboardError
            hasEntries
            retrying={query.isFetching}
            onRetry={() => {
              void query.refetch();
            }}
          />
        )}
        {!entries.length && emptyState}
        <WaveLeaderboardVirtualizedRows
          items={entries}
          getItemId={(entry) => entry.drop_id}
          leadingItemCount={0}
          windowKey={`${competition.id}:${sort}:${additionalActionOnly}:${JSON.stringify(priceRange)}`}
          layout={layout}
          scrollContainerRef={scrollContainerRef}
          fetchNextPage={query.fetchNextPage}
          fetchPreviousPage={() => Promise.resolve(undefined)}
          hasNextPage={query.hasNextPage}
          hasPreviousPage={false}
          isFetchingNextPage={query.isFetchingNextPage}
          isFetchingPreviousPage={false}
          isFetchNextPageError={query.isFetchNextPageError}
          isFetchPreviousPageError={false}
          autoLoadNext={viewMode === "list"}
          overscan={layout === "gallery" ? 1 : 2}
          retainAnchorOnContentResize
          measureLoadedRowsAtNaturalHeight
          renderItem={(entry) => (
            <CompetitionLeaderboardEntry
              entry={entry}
              contextCard={query.data?.pages
                .flatMap((page) => page.cards ?? [])
                .find((item) => item.entry.id === entry.entry_id)}
              updatedAt={query.dataUpdatedAt}
              viewMode={viewMode}
              sort={sort}
              position={entry.position}
              isVotingClosed={ended || maxReached}
            />
          )}
        />
      </>
    );
  }
  const renderLeaderboard = (additionalActions: ReactNode) => (
    <>
      {isApprove ? (
        <WaveApprovalStatusBar
          mobileActions={
            <>
              {mobileCreateAction && (
                <MobileLeaderboardCreateButton
                  label={createLabel}
                  onClick={mobileCreateAction}
                />
              )}
              {!isMainStage && additionalActions}
            </>
          }
          wave={presentation}
          approvedCount={winners.hasNextPage ? null : approvedCount}
          closeStatus={closeStatus}
          isApprovalCountError={winners.isError}
          retryApprovalCount={() => void winners.refetch()}
        />
      ) : (
        <WaveLeaderboardTime wave={presentation} withTopMargin={!isMainStage} />
      )}
      <WaveLeaderboardHeader
        additionalActionOnly={additionalActionOnly}
        onAdditionalActionChange={
          isMainStage
            ? (checked) =>
                setAdditionalActionScope(checked ? filterScope : null)
            : undefined
        }
        wave={presentation}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        sort={sort}
        onSortChange={setSort}
        onCreateDrop={isMainStage ? undefined : onCreateDrop}
        additionalActions={<>{additionalActions}</>}
        minPrice={priceRange.minPrice}
        maxPrice={priceRange.maxPrice}
        onPriceRangeChange={isCuration ? setPriceRange : undefined}
      />
    </>
  );
  return (
    <div
      className="tw-space-y-4"
      ref={providedScrollContainer ? undefined : localScrollContainer}
    >
      {competition.chain_id &&
        !additionalActionOnly &&
        priceRange.minPrice === undefined &&
        priceRange.maxPrice === undefined && (
          <PendingDecisionEntries
            waveId={wave.id}
            competitionId={competition.id}
            listed={entries.map(({ drop_id, chain_id }) => ({
              id: drop_id,
              chain_id,
            }))}
          />
        )}
      {/* Edit forms live above the rows: a save can move its entry. */}
      <EntryEditFormOwner>
        {isMainStage ? (
          renderLeaderboard(<CompetitionMySubmissions />)
        ) : (
          <CompetitionMySubmissions renderLeaderboard={renderLeaderboard} />
        )}
        {content}
      </EntryEditFormOwner>
    </div>
  );
}
