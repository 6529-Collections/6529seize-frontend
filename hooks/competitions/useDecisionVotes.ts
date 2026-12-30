"use client";

import "@/i18n/namespaces/competitions";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useVisibleVoteRead, useVoteReadScope } from "@/hooks/useVoteReadScope";
import {
  competitionScope,
  type CompetitionIdentity,
} from "@/services/api/competitions-api";
import {
  readDecisionActivity,
  readDecisionVoters,
  type DecisionVoteCursor,
  type DecisionVotePage,
  type DecisionVoteRequest,
} from "@/services/api/decision-vote-page";
import { InvalidVotePage } from "@/services/api/vote-page";
import { useCompetitionViewer } from "./useCompetitionQueries";

function uniqueRows<T>(
  pages: InfiniteData<DecisionVotePage<T>>,
  key: (row: T) => string
) {
  const ids = new Set<string>();
  for (const page of pages.pages) {
    for (const row of page.data) {
      const id = key(row);
      if (!id || ids.has(id))
        throw new InvalidVotePage("Invalid decision vote row");
      ids.add(id);
    }
  }
  return pages;
}

function useDecisionVotePages<T>(
  identity: CompetitionIdentity,
  resource: "voters" | "activity",
  read: (request: DecisionVoteRequest) => Promise<DecisionVotePage<T>>,
  key: (row: T) => string
) {
  const client = useQueryClient();
  const viewer = useCompetitionViewer();
  const scope = useVoteReadScope(
    JSON.stringify([identity.waveId, identity.competitionId, viewer, resource]),
    true
  );
  const queryKey = [
    QueryKey.COMPETITION_RESOURCE,
    { ...competitionScope(identity), viewer, session: scope.viewer },
    resource,
    "display",
  ] as const;
  const query = useInfiniteQuery({
    queryKey,
    enabled: !!scope.entry,
    queryFn: ({ pageParam, signal }) =>
      scope.read(signal, () => read({ identity, signal, cursor: pageParam })),
    initialPageParam: null as DecisionVoteCursor | null,
    getNextPageParam: (page) => page.next,
    select: (pages) => uniqueRows(pages, key),
    meta: { sitePreview: true },
    gcTime: 0,
    refetchInterval: resource === "activity" ? 30_000 : false,
    retry: false,
  });
  const data = useVisibleVoteRead(scope.entry, scope.viewer, query);
  const source = data?.pages[0]?.source;
  const freshness = (): MessageKey | null => {
    if (!source) return null;
    if (query.isError) return "competitions.voteListPrevious";
    if (source === "legacy") return "competitions.voteListRecorded";
    if (source === "finalized") return "competitions.voteListFinalized";
    return "competitions.voteListCompleted";
  };
  return {
    data,
    freshness: freshness(),
    isError: query.isError || query.fetchStatus === "paused",
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    // A page request during a refresh would reuse the pending request
    // without loading any more rows, or cancel the refresh.
    isRefetching: query.isRefetching,
    fetchNextPage: () => query.fetchNextPage({ cancelRefetch: false }),
    restart: () => void client.resetQueries({ queryKey, exact: true }),
  };
}

export function useDecisionVoters(identity: CompetitionIdentity) {
  return useDecisionVotePages(
    identity,
    "voters",
    readDecisionVoters,
    (row) => row.profile_id
  );
}

export function useDecisionActivity(identity: CompetitionIdentity) {
  return useDecisionVotePages(
    identity,
    "activity",
    readDecisionActivity,
    (row) => row.id
  );
}
