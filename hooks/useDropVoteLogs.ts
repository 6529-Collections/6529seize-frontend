"use client";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { getDefaultQueryRetry } from "@/components/react-query-wrapper/utils/query-utils";
import type { ApiDropVoteEditLog } from "@/generated/models/ApiDropVoteEditLog";
import {
  type VotePageCursor,
  readVotePage,
  votePageRetry,
} from "@/services/api/vote-page";
import { commonApiFetch } from "@/services/api/common-api";
import { useVoteReadScope, useVisibleVoteRead } from "@/hooks/useVoteReadScope";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";

const DROP_VOTE_LOGS_LIMIT = 20;
const DROP_VOTE_LOGS_SORT_DIRECTION = "DESC";

interface UseDropVoteLogsProps {
  readonly dropId: string;
  readonly enabled?: boolean | undefined;
}

const getDropVoteLogsEndpoint = (dropId: string): string =>
  `v2/drops/${encodeURIComponent(dropId)}/votes/logs`;

export function useDropVoteLogs({
  dropId,
  enabled = true,
}: UseDropVoteLogsProps) {
  const { entry, viewer, read } = useVoteReadScope(dropId, enabled);
  const retry = getDefaultQueryRetry();
  const start: VotePageCursor = { position: 0 };
  const query = useInfiniteQuery({
    queryKey: [
      QueryKey.DROP_VOTE_LOGS,
      {
        dropId: entry,
        limit: DROP_VOTE_LOGS_LIMIT,
        sortDirection: DROP_VOTE_LOGS_SORT_DIRECTION,
      },
      viewer,
    ],
    queryFn: ({ pageParam, signal }) =>
      read(signal, (id) =>
        readVotePage(pageParam, (onDisplaySource) =>
          commonApiFetch<ApiDropVoteEditLog[]>({
            endpoint: getDropVoteLogsEndpoint(id),
            signal,
            onDisplaySource,
            errorMode: "structured",
            params: {
              limit: DROP_VOTE_LOGS_LIMIT.toString(),
              offset: pageParam.position.toString(),
              sort_direction: DROP_VOTE_LOGS_SORT_DIRECTION,
            },
          })
        )
      ),
    initialPageParam: start,
    getNextPageParam: ({ body, source }, allPages) =>
      body.length === DROP_VOTE_LOGS_LIMIT
        ? { position: allPages.length * DROP_VOTE_LOGS_LIMIT, source }
        : null,
    enabled: !!entry,
    meta: { sitePreview: true },
    staleTime: 0,
    ...retry,
    retry: votePageRetry(retry.retry),
  });

  const data = useVisibleVoteRead(entry, viewer, query);
  const logs = useMemo<ApiDropVoteEditLog[]>(
    () => data?.pages.flatMap((page) => page.body) ?? [],
    [data]
  );

  return {
    logs,
    fetchNextPage: query.fetchNextPage,
    hasNextPage:
      !!data && !query.isFetching && !query.isError && query.hasNextPage,
    isLoading: enabled && !data && !query.isError,
    isFetchingNextPage: query.isFetchingNextPage,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
