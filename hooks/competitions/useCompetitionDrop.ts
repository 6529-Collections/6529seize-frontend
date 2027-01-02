"use client";

import { useMemo } from "react";
import { useVoteReadScope, useVisibleVoteRead } from "@/hooks/useVoteReadScope";
import { getCurrentProfileQueryViewer } from "@/services/auth/profile-query-viewer";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ApiDropCompetitionContext } from "@/generated/models/ApiDropCompetitionContext";
import type { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiCompetitionComputedPhase } from "@/generated/models/ApiCompetitionComputedPhase";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { fetchDropCompetitionContext } from "@/services/api/competitions-api";
import { fetchCompetitionEntryDrop } from "@/services/api/competition-entry-drops-api";
import { useWaveMayHaveCompetitionEntries } from "./useWaveMayHaveCompetitionEntries";
import { useCompetitionViewer } from "./useCompetitionQueries";

function winnerContext(
  drop: ExtendedDrop,
  entry: NonNullable<ApiDropCompetitionContext["entry"]>
) {
  if (drop.winning_context) return drop.winning_context;
  if (
    entry.rank === null ||
    !Number.isSafeInteger(entry.rank) ||
    entry.rank < 1 ||
    entry.won_at === null ||
    !Number.isFinite(entry.won_at)
  )
    return null;
  return { place: entry.rank, decision_time: entry.won_at, awards: [] };
}

export function applyCompetitionDropSummary(
  drop: ExtendedDrop,
  context: ApiDropCompetitionContext | undefined
): ExtendedDrop {
  const competition = context?.competition;
  const entry = context?.entry;
  const summary = context?.vote_summary;
  if (
    !competition ||
    !entry ||
    !summary ||
    entry.drop_id !== drop.id ||
    entry.wave_id !== drop.wave.id ||
    entry.competition_id !== competition.id ||
    competition.wave_id !== drop.wave.id
  )
    return drop;
  const isWinner = entry.status === ApiCompetitionEntryStatus.Winner;
  if (!isWinner && entry.status !== ApiCompetitionEntryStatus.Active)
    return drop;
  const winningContext = isWinner ? winnerContext(drop, entry) : null;
  if (isWinner && !winningContext) return drop;
  const votersCountAvailable =
    summary.voters_count_available ?? drop.voters_count_available;
  const result = {
    ...drop,
    drop_type: isWinner ? ApiDropType.Winner : ApiDropType.Participatory,
    ...(winningContext ? { winning_context: winningContext } : {}),
    competition_id: competition.id,
    competition_title: competition.title,
    rating: summary.rating,
    realtime_rating: summary.realtime_rating,
    rating_prediction: summary.rating_prediction,
    raters_count: summary.raters_count,
    ...(votersCountAvailable === undefined
      ? {}
      : { voters_count_available: votersCountAvailable }),
    rank: summary.rank,
    over_threshold_since_ms: summary.over_threshold_since_ms ?? null,
    top_raters: summary.top_raters,
    context_profile_context: drop.context_profile_context
      ? { ...drop.context_profile_context, rating: summary.user_vote }
      : null,
    wave: {
      ...drop.wave,
      voting_credit_type: competition.voting.credit_type as ApiWaveCreditType,
      voting_credit_scope: competition.voting
        .credit_scope as ApiWaveCreditScope,
      voting_period_start: competition.voting.starts_at,
      voting_period_end: competition.voting.ends_at,
    },
  };
  if (!isWinner) delete result.winning_context;
  return result;
}

function mayShowVote(
  permissions: { readonly view: boolean } | null | undefined,
  submitter: { readonly is_anonymous?: boolean } | null | undefined
) {
  return (
    permissions?.view === true && !!submitter && submitter.is_anonymous !== true
  );
}

function personalVote(context: ApiDropCompetitionContext) {
  const { competition, entry, vote_summary: summary } = context;
  const value = summary?.completed_user_vote;
  if (
    !competition ||
    !entry ||
    !mayShowVote(competition.permissions, entry.submitter) ||
    competition.type !== ApiCompetitionType.Rank ||
    competition.lifecycle !== ApiCompetitionLifecycle.Published ||
    competition.legacy_origin === true ||
    competition.computed_phase !== ApiCompetitionComputedPhase.VotingOpen ||
    competition.stays_on_site !== false ||
    !competition.chain_id ||
    entry.status !== ApiCompetitionEntryStatus.Active ||
    entry.won_at !== null ||
    !entry.chain_id ||
    !Number.isSafeInteger(entry.config_version) ||
    entry.config_version !== competition.config_version ||
    !summary ||
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    !Number.isSafeInteger(summary.user_vote) ||
    value === summary.user_vote
  )
    return undefined;
  return { completed: value, finalized: summary.user_vote };
}

function competitionDropKey(
  drop: ExtendedDrop,
  viewer: string | null,
  reference: ExtendedDrop["competition_entry"],
  session: string | null
) {
  return [
    QueryKey.COMPETITION_DROP_CONTEXT,
    {
      wave_id: drop.wave.id,
      drop_id: drop.id,
      viewer,
      ...(!reference && session ? { session } : {}),
      ...(reference && {
        competition_id: reference.competition_id,
        entry_id: reference.entry_id,
      }),
    },
  ];
}

export function cachedCompetitionDropContext(
  client: QueryClient,
  drop: ExtendedDrop,
  viewer: string | null
): ExtendedDrop["competition_context"] {
  const reference = drop.competition_entry;
  if (reference === null || typeof window === "undefined") return undefined;
  const key = competitionDropKey(
    drop,
    viewer,
    reference,
    reference ? null : getCurrentProfileQueryViewer()
  );
  const data = client.getQueryData<ApiDropCompetitionContext | null>(key);
  return data
    ? { viewer, waveId: drop.wave.id, dropId: drop.id, data }
    : undefined;
}

interface CompetitionDropOptions {
  readonly skipInWavesWithoutCompetition?: boolean;
  readonly loadDetail?: boolean;
}

export function useCompetitionDrop(
  drop: ExtendedDrop,
  options: CompetitionDropOptions = {}
) {
  const context = useCompetitionDropContext(drop, options);
  if (!context) {
    return options.loadDetail && drop.competition_context
      ? { ...drop, competition_context: undefined }
      : drop;
  }
  return {
    ...applyCompetitionDropSummary(drop, context.data),
    competition_context: context,
  };
}

export function useCompetitionDropContext(
  drop: ExtendedDrop,
  {
    skipInWavesWithoutCompetition = false,
    loadDetail = false,
  }: CompetitionDropOptions = {}
): ExtendedDrop["competition_context"] {
  const viewer = useCompetitionViewer();
  const waveMayHaveEntries = useWaveMayHaveCompetitionEntries(drop.wave.id);
  const reference = loadDetail ? undefined : drop.competition_entry;
  const mayBeEntry =
    reference !== null &&
    (reference !== undefined ||
      !skipInWavesWithoutCompetition ||
      waveMayHaveEntries);
  const detail = useVoteReadScope(
    drop.id,
    loadDetail && mayBeEntry && !drop.id.startsWith("temp-")
  );
  const context = useQuery({
    queryKey: competitionDropKey(drop, viewer, reference, detail.viewer),
    queryFn: async ({ signal }): Promise<ApiDropCompetitionContext | null> => {
      if (!reference) {
        return loadDetail
          ? detail.read(signal, (id) =>
              fetchDropCompetitionContext(drop.wave.id, id, signal)
            )
          : fetchDropCompetitionContext(drop.wave.id, drop.id, signal);
      }
      const entry = await fetchCompetitionEntryDrop(
        { waveId: drop.wave.id, competitionId: reference.competition_id },
        viewer,
        reference.entry_id,
        drop.id,
        signal,
        { wave: drop.wave, original: drop }
      );
      return entry
        ? {
            competition: entry.competition,
            entry: entry.entry,
            vote_summary: entry.vote_summary,
          }
        : null;
    },
    enabled: loadDetail
      ? !!detail.entry
      : mayBeEntry && !drop.id.startsWith("temp-"),
    retry: false,
    staleTime: loadDetail ? 0 : 15_000,
    refetchInterval: (query) =>
      query.state.data?.competition ? 15_000 : false,
  });
  const current = useVisibleVoteRead(detail.entry, detail.viewer, context);
  const snapshot = loadDetail ? current : context.data;
  const data = reference === null ? undefined : (snapshot ?? undefined);
  const comparison =
    data &&
    loadDetail &&
    detail.entry &&
    detail.viewer &&
    viewer &&
    data.entry?.drop_id === drop.id &&
    data.entry.wave_id === drop.wave.id &&
    data.competition?.wave_id === drop.wave.id &&
    data.entry.competition_id === data.competition.id
      ? personalVote(data)
      : undefined;
  return useMemo(
    () =>
      data
        ? {
            viewer,
            waveId: drop.wave.id,
            dropId: drop.id,
            data,
            ...(comparison ? { personalVote: comparison } : {}),
          }
        : undefined,
    [data, viewer, drop.wave.id, drop.id, comparison]
  );
}
