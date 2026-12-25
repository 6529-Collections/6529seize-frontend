"use client";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import type { ApiDropV2PageWithoutCount } from "@/generated/models/ApiDropV2PageWithoutCount";
import { DropSize, type ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { createFallbackWaveMin } from "@/services/api/drop-v2-mappers";
import { mapLeaderboardDropV2 } from "@/services/api/wave-drops-v2-api";
import {
  environmentManager,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { usePhoneNavigationScreenActive } from "@/contexts/PhoneNavigationScreenContext";
import { useMemo } from "react";

export const COMMUNITY_CURATIONS_DROPS_QUERY_KEY =
  QueryKey.COMMUNITY_CURATIONS_DROPS;

interface UseCommunityCurationsDropsProps {
  readonly limit: number;
  readonly enabled?: boolean | undefined;
}

interface CommunityCurationsDropsPage {
  readonly data: ApiDrop[];
  readonly page: number;
  readonly next: boolean;
}

const getUniqueDrops = (
  pages: CommunityCurationsDropsPage[] | undefined
): ExtendedDrop[] => {
  if (!pages) {
    return [];
  }

  const seen = new Set<string>();
  const drops: ExtendedDrop[] = [];

  for (const page of pages) {
    for (const drop of page.data) {
      if (seen.has(drop.id)) {
        continue;
      }
      seen.add(drop.id);
      drops.push({
        ...drop,
        type: DropSize.FULL,
        stableKey: drop.id,
        stableHash: drop.id,
      });
    }
  }

  return drops;
};

const mapCommunityCurationDropV2 = (drop: ApiDropV2): ApiDrop => {
  const authorBadges = drop.author.badges;
  const wave = {
    ...createFallbackWaveMin(authorBadges.profile_wave_id ?? ""),
    name: authorBadges.profile_wave_name ?? authorBadges.profile_wave_id ?? "",
    picture: authorBadges.profile_wave_pfp ?? null,
  };
  const mappedDrop = mapLeaderboardDropV2({ drop, wave });

  return {
    ...mappedDrop,
    wave,
  };
};

const fetchCommunityCurationsDrops = ({
  limit,
  page,
  signal,
}: {
  readonly limit: number;
  readonly page: number;
  readonly signal?: AbortSignal;
}): Promise<CommunityCurationsDropsPage> =>
  commonApiFetch<ApiDropV2PageWithoutCount>({
    endpoint: "v2/curated-profile-wave-drops",
    ...(signal && { signal }),
    params: {
      page: `${page}`,
      page_size: `${limit}`,
    },
  }).then((response) => ({
    data: response.data.map(mapCommunityCurationDropV2),
    page: response.page,
    next: response.next,
  }));

const FIRST_PAGE_TIMEOUT_MS = 20_000;

class FeedDeadlineError extends Error {
  constructor() {
    super("Profile Waves Feed initial request timed out");
    this.name = "TimeoutError";
  }
}

const fetchFirstPage = async (limit: number) => {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  // Race the whole read, including body parsing. Aborting the transport
  // alone cannot unblock Retry if the transport never settles.
  const deadline = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => {
      reject(new FeedDeadlineError());
      controller.abort();
    }, FIRST_PAGE_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      deadline,
      fetchCommunityCurationsDrops({
        limit,
        page: 1,
        signal: controller.signal,
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
};

export function useCommunityCurationsDrops({
  limit,
  enabled = true,
}: UseCommunityCurationsDropsProps) {
  const screenActive = usePhoneNavigationScreenActive();
  const client = useQueryClient();
  const queryKey = [COMMUNITY_CURATIONS_DROPS_QUERY_KEY, { limit }];
  const { retry } = client.defaultQueryOptions({ queryKey });
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }: { pageParam: number }) => {
      // Leave the query signal unread so the feed can still populate the
      // cache on navigation. Only a first page without cached data is timed.
      if (pageParam !== 1 || client.getQueryData(queryKey) !== undefined) {
        return fetchCommunityCurationsDrops({ limit, page: pageParam });
      }
      return fetchFirstPage(limit);
    },
    retry: (failureCount, error) => {
      if (error instanceof FeedDeadlineError) {
        return false;
      }
      if (typeof retry === "function") {
        return retry(failureCount, error);
      }
      const policy = retry ?? (environmentManager.isServer() ? 0 : 3);
      return typeof policy === "number" ? failureCount < policy : policy;
    },
    enabled: enabled && screenActive,
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.next ? lastPage.page + 1 : undefined,
    staleTime: 60_000,
  });

  const allDrops = useMemo(
    () => getUniqueDrops(query.data?.pages),
    [query.data?.pages]
  );

  return {
    ...query,
    allDrops,
    drops: allDrops,
  };
}
