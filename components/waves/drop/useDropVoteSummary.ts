"use client";

import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropVoteDistribution } from "@/generated/models/ApiDropVoteDistribution";
import type { ApiDropVoteSummary } from "@/generated/models/ApiDropVoteSummary";
import { isWsDropUpdateRefData, WsMessageType } from "@/helpers/Types";
import { useDebouncedQueryRefetch } from "@/hooks/useDebouncedQueryRefetch";
import { useVoteReadScope, useVisibleVoteRead } from "@/hooks/useVoteReadScope";
import { fetchDropVoteSummaryByIdV2 } from "@/services/api/drop-vote-summary-api";
import { useWebSocketMessage } from "@/services/websocket/useWebSocketMessage";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { getVoteSides } from "./dropVoteDistribution.helpers";

export type DropVoteSummaryState =
  | { readonly status: "disabled" }
  | { readonly status: "loading" }
  | {
      readonly status: "unavailable";
      readonly retry: () => void;
    }
  | {
      readonly status: "ready";
      readonly voteDistribution: ApiDropVoteDistribution;
      readonly retry: () => void;
    };

export const DISABLED_DROP_VOTE_SUMMARY_STATE = {
  status: "disabled",
} as const satisfies DropVoteSummaryState;

export function useDropVoteSummary({
  dropId,
  waveId,
  enabled,
}: {
  readonly dropId: string;
  readonly waveId: string;
  readonly enabled: boolean;
}): DropVoteSummaryState {
  const { entry, viewer, read } = useVoteReadScope(dropId, enabled);
  const query = useQuery<ApiDropVoteSummary>({
    queryKey: [
      QueryKey.DROP,
      { drop_id: entry, view: "vote-summary", waveId },
      viewer,
    ],
    queryFn: ({ signal }) =>
      read(signal, (id) => fetchDropVoteSummaryByIdV2(id, signal)),
    enabled: !!entry,
    staleTime: 0,
    retry: (count, error) =>
      count < 1 && error instanceof Error && !("status" in error),
    meta: { sitePreview: true },
  });
  const { isFetching, refetch } = query;
  const data = useVisibleVoteRead(entry, viewer, query);
  const refetchWhenEnabled = useCallback(
    () => (entry ? refetch() : Promise.resolve()),
    [entry, refetch]
  );
  const requestRefetch = useDebouncedQueryRefetch({
    refetch: refetchWhenEnabled,
    isFetching,
    isFetchingNextPage: false,
  });
  const onDropUpdate = useCallback(
    (message: ApiDrop) => {
      if (enabled && message.id === dropId && message.wave.id === waveId) {
        requestRefetch();
      }
    },
    [dropId, enabled, requestRefetch, waveId]
  );

  useWebSocketMessage<ApiDrop>(WsMessageType.DROP_RATING_UPDATE, onDropUpdate);
  useWebSocketMessage<ApiDrop>(WsMessageType.DROP_UPDATE, onDropUpdate);
  useWebSocketMessage<unknown>(
    WsMessageType.DROP_UPDATE_REF,
    useCallback(
      (message) => {
        if (
          enabled &&
          isWsDropUpdateRefData(message) &&
          message.drop_id === dropId &&
          message.wave_id === waveId &&
          message.update_type !== WsMessageType.DROP_REACTION_UPDATE
        ) {
          requestRefetch();
        }
      },
      [dropId, enabled, requestRefetch, waveId]
    )
  );

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);
  const candidate = data?.vote_distribution;

  if (!enabled) {
    return DISABLED_DROP_VOTE_SUMMARY_STATE;
  }
  if (candidate && getVoteSides(candidate)) {
    return {
      status: "ready",
      voteDistribution: candidate,
      retry,
    };
  }
  if (isFetching || !entry) {
    return { status: "loading" };
  }
  return { status: "unavailable", retry };
}
