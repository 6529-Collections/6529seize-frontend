"use client";
import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";

import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";
import { ApiCompetitionMyVotesSort } from "@/generated/models/ApiCompetitionMyVotesSort";
import useLocalPreference from "@/hooks/useLocalPreference";

import PrivilegedDropCreator, {
  DropMode,
} from "@/components/waves/PrivilegedDropCreator";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import { getVoteRationaleReplyMarkdown } from "@/helpers/waves/vote-rationale.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import { usePublicProfileModerationStatus } from "@/hooks/content-moderation/usePublicProfileModerationStatus";
import { isAuthSessionForProfile } from "@/components/auth/auth-session-scope";
import { getWalletAddress } from "@/services/auth/auth.utils";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useCompetitionSignatureFor } from "@/hooks/competitions/useCompetitionSignature";
import {
  competitionScope,
  fetchCompetitionCredits,
  setCompetitionVote,
  invalidateCompetition,
} from "@/services/api/competitions-api";
import {
  isRejectedCompetitionCommand,
  isCompetitionAccessError,
  newCompetitionRequestKey,
} from "@/helpers/competition.helpers";
import type { ApiSetCompetitionVoteRequest } from "@/generated/models/ApiSetCompetitionVoteRequest";
import MyStreamWaveMyVotesReset from "@/components/brain/my-stream/votes/MyStreamWaveMyVotesReset";
import { useCompetition } from "@/contexts/CompetitionContext";
import {
  useCompetitionResource,
  useCompetitionViewer,
} from "@/hooks/competitions/useCompetitionQueries";
import { useCompetitionEntryDrops } from "@/hooks/competitions/useCompetitionEntryDrops";
import { useCompetitionDropNavigation } from "@/hooks/competitions/useCompetitionDropNavigation";
import MyStreamWaveMyVote from "@/components/brain/my-stream/votes/MyStreamWaveMyVote";
import { CompetitionVoteForm } from "./CompetitionVote";
import { CompetitionState, COMPETITION_BUTTON } from "./CompetitionState";
import { CompetitionMyVotesSort } from "./CompetitionMyVotesSort";
import { CompetitionLoadMore } from "./CompetitionLoadMore";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { useInView } from "@/hooks/useInView";
import { formatInteger } from "@/i18n/format";
import type { ApiCompetitionMyVote } from "@/generated/models/ApiCompetitionMyVote";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";

function VisibleVoteInput(props: ComponentProps<typeof CompetitionVoteForm>) {
  const [ref, visible] = useInView<HTMLDivElement>({ rootMargin: "200px 0px" });
  return (
    <CompetitionVoteForm
      {...props}
      budgetEnabled={visible}
      budgetVisibilityRef={ref}
    />
  );
}

function UnavailableVote({
  vote,
  retry,
  disabled,
  onSubmittingChange,
  mobile,
}: {
  readonly vote: ApiCompetitionMyVote;
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly retry: () => void;
  readonly disabled: boolean;
  readonly mobile: boolean;
}) {
  const { competition } = useCompetition();
  const locale = useBrowserLocale();
  const [ref, visible] = useInView<HTMLElement>({ rootMargin: "200px 0px" });
  return (
    <article
      ref={ref}
      aria-label={`${t(locale, "competitions.voteValue")}: ${formatInteger(locale, vote.value)}`}
      className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-p-4"
    >
      <p className="tw-text-sm tw-text-iron-400">
        {t(locale, "drop.media.previewUnavailable")}
      </p>
      <p className="tw-text-sm tw-text-iron-200">
        {t(locale, "competitions.voteValue")}:{" "}
        {formatInteger(locale, vote.value)}
      </p>
      <button
        type="button"
        className={`${COMPETITION_BUTTON} tw-mb-3`}
        onClick={retry}
      >
        {t(locale, "competitions.retry")}
      </button>
      <CompetitionVoteForm
        competition={competition}
        entryId={vote.entry_id}
        dropId={vote.drop_id}
        disabled={disabled}
        budgetEnabled={visible}
        onSubmittingChange={onSubmittingChange}
        compact
        myVotes
        mobile={mobile}
      />
    </article>
  );
}

function MyVotesLoadMore({
  query,
  paused,
}: {
  readonly query: ReturnType<typeof useCompetitionResource<"votes/me">>;
  readonly paused: boolean;
}) {
  const [ref, visible] = useInView<HTMLDivElement>({
    freezeOnceVisible: false,
    rootMargin: "200px 0px",
  });
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } =
    query;
  useEffect(() => {
    if (
      visible &&
      hasNextPage &&
      !isFetching &&
      !isFetchNextPageError &&
      !paused
    )
      void fetchNextPage({ cancelRefetch: false });
  }, [
    visible,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    fetchNextPage,
    paused,
  ]);
  return (
    <div ref={ref}>
      <CompetitionLoadMore
        query={{
          hasNextPage,
          isFetchingNextPage: isFetching,
          fetchNextPage: () => fetchNextPage({ cancelRefetch: false }),
        }}
      />
    </div>
  );
}

export default function CompetitionMyVotes() {
  const { competition } = useCompetition();
  const viewer = useCompetitionViewer();
  return (
    <ScopedCompetitionMyVotes
      key={`${competition.wave_id}:${competition.id}:${viewer ?? "anonymous"}`}
      viewer={viewer}
    />
  );
}

const isMyVotesSort = (value: unknown): value is ApiCompetitionMyVotesSort =>
  value === ApiCompetitionMyVotesSort.VoteAmount ||
  value === ApiCompetitionMyVotesSort.Leaderboard ||
  value === ApiCompetitionMyVotesSort.LastVoted;

function ScopedCompetitionMyVotes({
  viewer,
}: {
  readonly viewer: string | null;
}) {
  const { competition, wave } = useCompetition();
  const { isApp } = useDeviceInfo();
  const isMobileViewport = useIsMobileLayoutViewport();
  const mobile = isApp || isMobileViewport;
  const [selectionMode, setSelectionMode] = useState(false);
  const isSelecting = selectionMode;
  const locale = useBrowserLocale();
  // Votes move to the 6529 Network: shown, but not changeable here.
  const votesPaused = useWavesWritesPaused("votes");
  const canVoteNow = competition.permissions.vote && !votesPaused;
  const chainWriters = useChainWavesWriters();
  const [sort, setSort] = useLocalPreference<ApiCompetitionMyVotesSort>(
    `competitionMyVotesSort_${competition.wave_id}_${competition.id}_${viewer ?? "anonymous"}`,
    ApiCompetitionMyVotesSort.VoteAmount,
    isMyVotesSort
  );
  const [rationale, setRationale] = useState<{
    drop: ExtendedDrop;
    partId: number;
    markdown: string;
    key: number;
  } | null>(null);
  const rationaleSequence = useRef(0);
  const rationaleTrigger = useRef<HTMLElement | null>(null);
  const closeRationale = () => {
    setRationale(null);
    rationaleTrigger.current?.focus();
  };
  const explainVote = (drop: ExtendedDrop, total: number, change: number) => {
    const partId = drop.parts.at(0)?.part_id;
    if (partId === undefined) return;
    rationaleTrigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    rationaleSequence.current += 1;
    setRationale({
      drop,
      partId,
      markdown: getVoteRationaleReplyMarkdown({
        voteTotal: total,
        voteChange: change,
        locale,
      }),
      key: rationaleSequence.current,
    });
  };
  const query = useCompetitionResource(
    { waveId: competition.wave_id, competitionId: competition.id },
    "votes/me",
    { include: "cards", sort },
    !!viewer
  );
  // Votes reset on the 6529 Network, hidden until 6529.io's index reads them.
  const [chainResets, setChainResets] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const votes = useMemo(
    () =>
      (query.data?.pages.flatMap((page) => page.data) ?? []).filter(
        (vote) =>
          vote.entry_status === ApiCompetitionEntryStatus.Active &&
          !chainResets.has(vote.drop_id)
      ),
    [query.data, chainResets]
  );
  const cards = useMemo(
    () => ({
      contexts: query.data?.pages.flatMap((page) => page.cards ?? []) ?? [],
      updatedAt: query.dataUpdatedAt,
    }),
    [query.data, query.dataUpdatedAt]
  );
  const entries = useMemo(
    () =>
      votes.map((vote) => ({ entryId: vote.entry_id, dropId: vote.drop_id })),
    [votes]
  );
  const drops = useCompetitionEntryDrops(entries, cards);
  const onDropClick = useCompetitionDropNavigation();
  const identity = {
    waveId: competition.wave_id,
    competitionId: competition.id,
  };
  const credits = useQuery({
    queryKey: [
      QueryKey.COMPETITION_CREDITS,
      { ...competitionScope(identity), viewer },
    ],
    queryFn: ({ signal }) =>
      fetchCompetitionCredits(identity, undefined, signal),
    enabled: !!viewer,
    retry: false,
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [resetting, setResetting] = useState(false);
  const [submittingVotes, setSubmittingVotes] = useState(0);
  const onSubmittingChange = useCallback((submitting: boolean) => {
    setSubmittingVotes((count) => count + (submitting ? 1 : -1));
  }, []);
  const client = useQueryClient();
  const { requestAuth, connectedProfile, activeProfileProxy } = useAuth();
  // Warm the existing posting check before the first Explain vote gesture.
  usePublicProfileModerationStatus(connectedProfile?.id);
  const sign = useCompetitionSignatureFor(competition);
  const pendingResets = useRef(new Map<string, ApiSetCompetitionVoteRequest>());
  const activeScope = useRef(true);
  useLayoutEffect(() => {
    activeScope.current = true;
    return () => {
      activeScope.current = false;
    };
  }, []);
  const assertActiveScope = () => {
    if (!activeScope.current) throw new Error("Voting session changed");
  };
  const allSelected =
    votes.length > 0 && votes.every((vote) => selected.has(vote.drop_id));
  const resetVote = async (dropId: string) => {
    const vote = votes.find((item) => item.drop_id === dropId);
    if (vote?.entry_status !== ApiCompetitionEntryStatus.Active || !canVoteNow)
      throw new Error("Vote cannot be reset");
    if (chainWriters) {
      // On the 6529 Network the reset carries its own signature.
      assertActiveScope();
      await chainWriters.vote({ dropId, amount: 0 });
      // The list drops the vote at once. 6529.io's index shows the reset
      // once it has read the block; a refetch now would bring the old vote
      // back.
      setChainResets((current) => new Set(current).add(dropId));
      scheduleIndexRefresh(async () => {
        try {
          await invalidateCompetition(client, identity);
        } finally {
          setChainResets((current) => {
            const next = new Set(current);
            next.delete(dropId);
            return next;
          });
        }
      });
      return;
    }
    const address = getWalletAddress();
    const assertCurrentActor = () => {
      assertActiveScope();
      if (
        !isAuthSessionForProfile({
          address,
          profileId: connectedProfile?.id,
          proxyProfileId: activeProfileProxy?.created_by.id,
        })
      )
        throw new Error("Voting session changed");
    };
    assertActiveScope();
    if (!viewer || !(await requestAuth()).success)
      throw new Error("Authentication required");
    assertCurrentActor();
    const key = `${viewer}:${competition.config_version}:${vote.entry_id}`;
    let body = pendingResets.current.get(key);
    if (!body) {
      body = {
        idempotency_key: newCompetitionRequestKey(),
        config_version: competition.config_version,
        value: 0,
      };
      if (competition.voting.signature_required)
        body.signature = await sign(
          "VOTE_SET",
          { value: 0 },
          vote.entry_id,
          dropId
        );
      pendingResets.current.set(key, body);
    }
    assertCurrentActor();
    try {
      await setCompetitionVote(identity, vote.entry_id, body);
      pendingResets.current.delete(key);
      await invalidateCompetition(client, identity);
    } catch (error) {
      if (isRejectedCompetitionCommand(error))
        pendingResets.current.delete(key);
      throw error;
    }
  };

  if (!viewer)
    return (
      <p className="tw-p-4 tw-text-sm tw-italic tw-text-iron-500">
        {t(locale, "competitions.signIn")}
      </p>
    );
  const toolbar = (
    <MyStreamWaveMyVotesReset
      mobile={mobile}
      isSelecting={isSelecting}
      onToggleSelection={() => {
        setSelectionMode(mobile && !selectionMode);
        setSelected(new Set());
      }}
      toolbarContent={
        <CompetitionMyVotesSort
          sort={sort}
          disabled={resetting || submittingVotes > 0}
          onChange={(value) => {
            if (value === sort) return;
            setSelected(new Set());
            setSort(value);
          }}
        />
      }
      waveId={competition.wave_id}
      haveDrops={votes.length > 0}
      selected={selected}
      allItemsSelected={allSelected}
      availableVotes={
        competition.voting.credit_scope === "WAVE"
          ? (credits.data?.remaining ?? null)
          : null
      }
      isVotingClosed={!canVoteNow}
      resetVote={resetVote}
      onResettingChange={setResetting}
      onToggleSelectAll={() => {
        setSelectionMode(true);
        setSelected(
          allSelected ? new Set() : new Set(votes.map((vote) => vote.drop_id))
        );
      }}
      removeSelected={(dropId) =>
        setSelected((current) => {
          const next = new Set(current);
          next.delete(dropId);
          return next;
        })
      }
    />
  );
  if (query.isPending)
    return (
      <div>
        {toolbar}
        <CompetitionState />
      </div>
    );
  if (query.isError && (!query.data || isCompetitionAccessError(query.error)))
    return (
      <div>
        {toolbar}
        <CompetitionState error retry={() => void query.refetch()} />
      </div>
    );
  const loadingDrops = drops.some(
    (result) => result.isPending && result.isFetching
  );
  return (
    <div>
      {toolbar}
      {query.isRefetchError && (
        <CompetitionState error retry={() => void query.refetch()} />
      )}

      {!votes.length && (
        <p className="tw-px-2 tw-py-10 tw-text-left tw-text-sm tw-italic tw-text-iron-500 sm:tw-px-4">
          {t(locale, "waves.myVotes.empty")}
        </p>
      )}
      {drops.map((result, index) => {
        const vote = votes[index]!;
        if (result.isPending && result.isFetching) return null;
        if (
          !result.data ||
          (result.isError && isCompetitionAccessError(result.error))
        )
          return (
            <UnavailableVote
              key={vote.entry_id}
              vote={vote}
              mobile={mobile}
              disabled={!canVoteNow || resetting}
              onSubmittingChange={onSubmittingChange}
              retry={() => {
                void result.refetch();
                void query.refetch();
              }}
            />
          );
        const entryDrop = result.data.drop;
        const isClosed =
          !canVoteNow ||
          result.data.entry.status !== ApiCompetitionEntryStatus.Active;
        return (
          <div
            key={vote.entry_id}
            className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-800"
          >
            <MyStreamWaveMyVote
              mobile={mobile}
              isSelecting={isSelecting}
              onEnterSelection={() => {
                setSelectionMode(true);
                setSelected((current) => new Set(current).add(vote.drop_id));
              }}
              drop={result.data.drop}
              isResetting={resetting}
              isChecked={selected.has(vote.drop_id)}
              onToggleCheck={(dropId) =>
                setSelected((current) => {
                  const next = new Set(current);
                  if (next.has(dropId)) next.delete(dropId);
                  else next.add(dropId);
                  return next;
                })
              }
              onDropClick={onDropClick}
              isVotingClosed={isClosed}
              winningThreshold={
                competition.type === ApiCompetitionType.Approve
                  ? competition.winners.winning_min_threshold
                  : null
              }
              voteInput={
                <VisibleVoteInput
                  competition={competition}
                  entryId={vote.entry_id}
                  dropId={vote.drop_id}
                  disabled={isClosed || resetting}
                  compact
                  myVotes
                  mobile={mobile}
                  onSubmittingChange={onSubmittingChange}
                  onExplainVote={
                    entryDrop.wave.authenticated_user_eligible_to_chat !==
                      true || entryDrop.parts.at(0)?.part_id === undefined
                      ? undefined
                      : (total, change) => explainVote(entryDrop, total, change)
                  }
                />
              }
            />
            {rationale?.drop.id === vote.drop_id && (
              <div className="tw-mx-2 tw-mb-6 tw-mt-4 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-iron-950 tw-px-4 tw-py-3 sm:tw-mx-4">
                <p className="tw-mb-3 tw-mt-0 tw-text-xs tw-leading-5 tw-text-iron-400">
                  {t(locale, "waves.voteRationale.savedDescription")}
                </p>
                <PrivilegedDropCreator
                  activeDrop={{
                    action: ActiveDropAction.REPLY,
                    drop: rationale.drop,
                    partId: rationale.partId,
                  }}
                  onCancelReplyQuote={closeRationale}
                  onDropAddedToQueue={closeRationale}
                  wave={wave}
                  dropId={null}
                  fixedDropMode={DropMode.CHAT}
                  focusOnInitialActiveDrop
                  initialMarkdown={rationale.markdown}
                  initialMarkdownKey={`${rationale.drop.id}:${rationale.key}`}
                />
              </div>
            )}
          </div>
        );
      })}
      {loadingDrops && <CompetitionState />}
      <MyVotesLoadMore query={query} paused={resetting} />
    </div>
  );
}
