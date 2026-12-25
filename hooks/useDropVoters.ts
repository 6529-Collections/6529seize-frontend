"use client";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { getDefaultQueryRetry } from "@/components/react-query-wrapper/utils/query-utils";
import type { ApiDropVoter } from "@/generated/models/ApiDropVoter";
import type { ApiDropVotersPage } from "@/generated/models/ApiDropVotersPage";
import {
  type VotePageCursor,
  readVotePage,
  votePageRetry,
} from "@/services/api/vote-page";
import { commonApiFetch } from "@/services/api/common-api";
import { useVoteReadScope, useVisibleVoteRead } from "@/hooks/useVoteReadScope";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";

const DROP_VOTERS_PAGE_SIZE = 20;
const DROP_VOTERS_SORT_DIRECTION = "DESC";

interface UseDropVotersProps {
  readonly dropId: string;
  readonly enabled?: boolean | undefined;
}

const getDropVotesEndpoint = (dropId: string): string =>
  `v2/drops/${encodeURIComponent(dropId)}/votes`;

export function useDropVoters({ dropId, enabled = true }: UseDropVotersProps) {
  const { entry, viewer, read } = useVoteReadScope(dropId, enabled);
  const retry = getDefaultQueryRetry();
  const start: VotePageCursor = { position: 1 };
  const query = useInfiniteQuery({
    queryKey: [
      QueryKey.DROP_VOTERS,
      {
        dropId: entry,
        pageSize: DROP_VOTERS_PAGE_SIZE,
        sortDirection: DROP_VOTERS_SORT_DIRECTION,
      },
      viewer,
    ],
    queryFn: ({ pageParam, signal }) =>
      read(signal, (id) =>
        readVotePage(pageParam, (onDisplaySource) =>
          commonApiFetch<ApiDropVotersPage>({
            endpoint: getDropVotesEndpoint(id),
            signal,
            onDisplaySource,
            errorMode: "structured",
            params: {
              page_size: DROP_VOTERS_PAGE_SIZE.toString(),
              page: pageParam.position.toString(),
              sort_direction: DROP_VOTERS_SORT_DIRECTION,
            },
          })
        )
      ),
    initialPageParam: start,
    getNextPageParam: ({ body, source }, allPages) =>
      body.next
        ? {
            position:
              typeof body.page === "number"
                ? body.page + 1
                : allPages.length + 1,
            source,
          }
        : null,
    enabled: !!entry,
    meta: { sitePreview: true },
    staleTime: 0,
    ...retry,
    retry: votePageRetry(retry.retry),
  });

  const data = useVisibleVoteRead(entry, viewer, query);
  const voters = useMemo<ApiDropVoter[]>(
    () => data?.pages.flatMap((page) => page.body.data) ?? [],
    [data]
  );

  const count = data?.pages[0]?.body.count;
  return {
    voters,
    count:
      count !== undefined && Number.isSafeInteger(count) && count >= 0
        ? count
        : undefined,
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
