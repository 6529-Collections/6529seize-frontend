"use client";
import "@/i18n/namespaces/wave-sidebar";
import { usePhoneNavigationScreenActive } from "@/contexts/PhoneNavigationScreenContext";
import { useWaveSidebarSearch } from "@/hooks/useWaveSidebarSearch";
import { useWaveDiscoveryViewer } from "@/hooks/useWaveDiscoveryViewer";
import { useWaveSidebarCollection } from "@/hooks/useWaveSidebarCollection";

import useDeviceInfo from "@/hooks/useDeviceInfo";
import useCreateModalState from "@/hooks/useCreateModalState";
import { faPlus } from "@fortawesome/free-solid-svg-icons";
import FontAwesomeSvgIcon from "@/components/common/icons/FontAwesomeSvgIcon";
import React, { useEffect, useEffectEvent, useRef } from "react";
import UnifiedWavesListEmpty from "./UnifiedWavesListEmpty";
import { UnifiedWavesListLoader } from "./UnifiedWavesListLoader";
import type { UnifiedWavesListWavesHandle } from "./UnifiedWavesListWaves";
import UnifiedWavesListWaves from "./UnifiedWavesListWaves";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";
import { useShowFollowingWaves } from "@/hooks/useShowFollowingWaves";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import { useAuth } from "@/components/auth/Auth";
import { isAuthResolving } from "@/components/auth/authResolution";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import Button from "@/components/utils/button/Button";
import { JoinedWavesListRecovery } from "./JoinedWavesListRecovery";

interface UnifiedWavesListProps {
  readonly hasLoadingError?: boolean | undefined;
  readonly retryLoading?: (() => void) | undefined;
  readonly waves: MinimalWave[];
  readonly fetchNextPage: () => void;
  readonly hasNextPage: boolean | undefined;
  readonly isFetching: boolean;
  readonly isPinnedWavesLoading?: boolean;
  readonly isFetchingNextPage: boolean;
  readonly onHover: (waveId: string) => void;
  readonly scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

const UnifiedWavesList: React.FC<UnifiedWavesListProps> = ({
  waves,
  hasLoadingError = false,
  retryLoading,
  fetchNextPage,
  hasNextPage,
  isFetching,
  isPinnedWavesLoading = false,
  isFetchingNextPage,
  onHover,
  scrollContainerRef,
}) => {
  const screenActive = usePhoneNavigationScreenActive();
  const { isApp } = useDeviceInfo();
  const { openWave } = useCreateModalState();
  const locale = useBrowserLocale();
  const [savedCollection] = useWaveSidebarCollection();
  const { canUseCollections, key } = useWaveDiscoveryViewer();
  const [search] = useWaveSidebarSearch(key ?? "guest");
  const isSearching = Boolean(search.trim());
  const collection = canUseCollections ? savedCollection : "all";
  const { connectedProfile, activeProfileProxy, fetchingProfile } = useAuth();
  const { connectionState } = useSeizeConnectContext();
  // This list already consumes the wallet identity through discovery. Keep
  // its empty state pending until wallet and profile restoration settle.
  const collectionFetching =
    isFetching ||
    isAuthResolving(connectionState, fetchingProfile) ||
    (collection === "pinned" && isPinnedWavesLoading);
  const initialLoading =
    !isSearching && collectionFetching && waves.length === 0;
  const loadingMore = !isSearching && isFetchingNextPage;
  const [following] = useShowFollowingWaves();
  const isJoinedFilterActive =
    following && !!connectedProfile?.handle && !activeProfileProxy;
  // Refs to the scroll container and sentinel
  const listRef = useRef<UnifiedWavesListWavesHandle>(null);

  // Track if we've triggered a fetch to avoid multiple triggers
  const hasFetchedRef = useRef(false);

  const triggerFetchNextPage = useEffectEvent(() => {
    hasFetchedRef.current = true;
    fetchNextPage();
  });

  // Reset the fetch flag when dependencies change
  useEffect(() => {
    hasFetchedRef.current = false;
  }, [hasNextPage, isFetchingNextPage, isFetching]);

  // Set up intersection observer for infinite scrolling
  useEffect(() => {
    const sentinel = listRef.current?.sentinelRef.current;
    if (
      !screenActive ||
      !sentinel ||
      hasLoadingError ||
      isFetching ||
      isSearching ||
      collection === "pinned" ||
      !hasNextPage ||
      isFetchingNextPage
    )
      return;

    const cb = (entries: IntersectionObserverEntry[]) => {
      const [entry] = entries;
      if (
        entry?.isIntersecting &&
        hasNextPage &&
        !isFetchingNextPage &&
        !hasFetchedRef.current
      ) {
        triggerFetchNextPage();
      }
    };

    const obs = new IntersectionObserver(cb, {
      root: listRef.current?.containerRef.current ?? null,
      rootMargin: "100px",
    });

    obs.observe(sentinel);

    return () => obs.disconnect();
  }, [
    screenActive,
    collection,
    isSearching,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
    hasLoadingError,
  ]);

  return (
    <div className="tw-mb-4">
      <div
        className={
          isApp
            ? "tw-h-full tw-bg-transparent tw-py-1 [--wave-sidebar-background:#0d0d0e]"
            : "tw-h-full tw-rounded-xl tw-bg-iron-950 tw-py-4 tw-ring-1 tw-ring-inset tw-ring-iron-800 [--wave-sidebar-background:theme(colors.iron.950)]"
        }
      >
        {!isApp && (
          <div className="tw-mb-4 tw-w-full tw-px-4">
            <Button onClick={openWave} variant="primary" size="sm" fullWidth>
              <FontAwesomeSvgIcon
                icon={faPlus}
                className="tw-size-3.5 tw-flex-shrink-0"
              />
              <span>{t(locale, "waves.create.dialog.waveTitle")}</span>
            </Button>
          </div>
        )}

        <div className="tw-w-full">
          {/* Unified Waves List */}
          <UnifiedWavesListWaves
            ref={listRef}
            isLoading={collectionFetching || isFetchingNextPage}
            announceListLoading={initialLoading || loadingMore}
            waves={waves}
            onHover={onHover}
            scrollContainerRef={scrollContainerRef}
          />

          {/* Loading indicator and intersection trigger */}
          <UnifiedWavesListLoader
            isFetching={initialLoading}
            isFetchingNextPage={loadingMore}
          />

          {/* Empty state */}
          {!isSearching && collection !== "pinned" && (
            <JoinedWavesListRecovery
              collection={collection}
              hasError={hasLoadingError}
              hasNextPage={hasNextPage === true}
              isFetching={collectionFetching || isFetchingNextPage}
              onLoadMore={fetchNextPage}
              onRetry={retryLoading ?? fetchNextPage}
            />
          )}
          {!isSearching && !hasLoadingError && (
            <UnifiedWavesListEmpty
              sortedWaves={waves}
              isFetching={collectionFetching}
              isFetchingNextPage={isFetchingNextPage}
              emptyMessage={
                isJoinedFilterActive
                  ? t(locale, "waves.sidebar.joinedEmptyMessage")
                  : undefined
              }
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default UnifiedWavesList;
