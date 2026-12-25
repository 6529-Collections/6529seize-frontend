"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-media";
import { AuthContext } from "@/components/auth/Auth";
import SpinnerLoader from "@/components/common/SpinnerLoader";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { DropLocation } from "@/components/waves/drops/Drop";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import DropsList from "./DropsList";

const REQUEST_SIZE = 10;

type WaveWithChatScope = {
  readonly chat?: {
    readonly scope?: {
      readonly group?: {
        readonly is_direct_message?: boolean | undefined;
      } | null;
    } | null;
  } | null;
};

export default function Drops({
  blockedProfileActivity = false,
}: {
  readonly blockedProfileActivity?: boolean;
}) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const { isApp } = useDeviceInfo();
  const params = useParams();
  const handleOrWallet = (params?.["user"] as string)?.toLowerCase();
  const { connectedProfile } = useContext(AuthContext);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    status,
  } = useInfiniteQuery({
    queryKey: [
      QueryKey.PROFILE_DROPS,
      {
        handleOrWallet,
        context_profile: connectedProfile?.handle ?? null,
        public_only: true,
      },
    ],
    queryFn: async ({ pageParam }: { pageParam: number | null }) => {
      const params: Record<string, string> = {
        limit: `${REQUEST_SIZE}`,
        author: handleOrWallet,
        include_replies: "true",
        public_only: "true",
      };
      if (pageParam) {
        params["serial_no_less_than"] = `${pageParam}`;
      }
      if (connectedProfile?.handle) {
        params["context_profile"] = connectedProfile.handle;
      }
      return await commonApiFetch<ApiDrop[]>({
        endpoint: `/drops`,
        params,
      });
    },
    initialPageParam: null,
    placeholderData: keepPreviousData,
    getNextPageParam: (lastPage) => lastPage.at(-1)?.serial_no ?? null,
  });

  const [drops, setDrops] = useState<ExtendedDrop[]>([]);

  useEffect(
    () =>
      setDrops(
        data?.pages.flat().map((drop) => ({
          ...drop,
          type: DropSize.FULL,
          stableKey: drop.id,
          stableHash: drop.id,
        })) ?? []
      ),
    [data]
  );

  const onBottomIntersection = useCallback(() => {
    if (drops.length < REQUEST_SIZE) {
      return;
    }

    if (
      status === "pending" ||
      isFetching ||
      isFetchingNextPage ||
      !hasNextPage
    ) {
      return;
    }

    fetchNextPage();
  }, [
    drops.length,
    status,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  ]);

  useEffect(() => {
    const options = {
      root: null,
      rootMargin: "0px",
      threshold: 1.0,
    };

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        onBottomIntersection();
      }
    }, options);

    observerRef.current = observer;

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [onBottomIntersection]);

  useEffect(() => {
    if (bottomRef.current && observerRef.current) {
      observerRef.current.observe(bottomRef.current);
    }

    return () => {
      if (bottomRef.current && observerRef.current) {
        observerRef.current.unobserve(bottomRef.current);
      }
    };
  }, [drops]);

  const navigateToDropWave = (drop: Pick<ApiDrop, "wave" | "serial_no">) => {
    const waveInfo = drop.wave as WaveWithChatScope;
    const isDirectMessage =
      waveInfo.chat?.scope?.group?.is_direct_message ?? false;
    router.push(
      getWaveRoute({
        waveId: drop.wave.id,
        serialNo: drop.serial_no,
        isDirectMessage,
        isApp,
      })
    );
  };

  const onQuoteClick = (drop: ApiDrop) => {
    navigateToDropWave(drop);
  };

  const onDropContentClick = (drop: ExtendedDrop) => {
    navigateToDropWave(drop);
  };

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  if (status === "pending") {
    return <SpinnerLoader text={t(locale, "dropMedia.publicList.loading")} />;
  }

  if (!drops.length && !isFetching) {
    return (
      <div className="tw-text-sm tw-italic tw-text-iron-500">
        {t(locale, "dropMedia.publicList.noDrops")}
      </div>
    );
  }

  return (
    <div className="tw-overflow-hidden" ref={scrollContainerRef}>
      <DropsList
        scrollContainerRef={scrollContainerRef}
        drops={drops}
        showWaveInfo={true}
        onReply={() => {}}
        onReplyClick={() => {}}
        serialNo={null}
        targetDropRef={null}
        showReplyAndQuote={false}
        activeDrop={null}
        onQuoteClick={onQuoteClick}
        onDropContentClick={onDropContentClick}
        dropViewDropId={null}
        location={DropLocation.PROFILE}
        moderationPresentation={
          blockedProfileActivity ? "profile-activity" : "default"
        }
      />
      <div ref={bottomRef} style={{ height: "1px" }} />
      {isFetchingNextPage && (
        <SpinnerLoader text={t(locale, "dropMedia.publicList.loadingMore")} />
      )}
    </div>
  );
}
