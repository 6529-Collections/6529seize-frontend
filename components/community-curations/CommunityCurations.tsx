"use client";

import Button from "@/components/utils/button/Button";
import { DiscoverWavesLink } from "@/components/waves/discovery/DiscoverWavesLink";
import { COMMUNITY_CURATIONS_LIMIT } from "@/components/community-curations/communityCurations.constants";
import CommunityCurationsMasonry from "@/components/community-curations/CommunityCurationsMasonry";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useCommunityCurationsDrops } from "@/hooks/useCommunityCurationsDrops";
import { t } from "@/i18n/messages";
import { usePersistentScrollOffset } from "@/components/token-list/hooks/usePersistentScrollOffset";
import { PROFILE_WAVES_FEED_SCROLL_KEY } from "@/helpers/waves/profile-feed-navigation";
import { commitWaveNavigationContent } from "@/helpers/waves/wave-navigation-transition";
import {
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import { useScrollPositionContext } from "@/contexts/ScrollPositionContext";

const COMMUNITY_CURATIONS_SKELETON_COLUMNS = [
  {
    id: "left",
    className: "tw-flex",
    cards: [
      { id: "compact", mediaHeight: 210, lines: 2 },
      { id: "feature", mediaHeight: 390, lines: 2 },
      { id: "portrait", mediaHeight: 350, lines: 3 },
    ],
  },
  {
    id: "middle",
    className: "tw-hidden md:tw-flex",
    cards: [
      { id: "tall", mediaHeight: 320, lines: 4 },
      { id: "balanced", mediaHeight: 280, lines: 4 },
      { id: "wide", mediaHeight: 260, lines: 2 },
    ],
  },
  {
    id: "right",
    className: "tw-hidden xl:tw-flex",
    cards: [
      { id: "mid", mediaHeight: 250, lines: 3 },
      { id: "short", mediaHeight: 220, lines: 3 },
    ],
  },
] as const;

const COMMUNITY_CURATIONS_SKELETON_LINE_IDS = [
  "headline",
  "summary",
  "detail",
  "caption",
] as const;

function CommunityCurationsSkeletonCard({
  lines,
  mediaHeight,
}: {
  readonly lines: number;
  readonly mediaHeight: number;
}) {
  return (
    <div className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950/75">
      <div
        className="tw-animate-pulse tw-bg-iron-900"
        style={{ height: mediaHeight }}
      />
      <div className="tw-p-4">
        <div className="tw-flex tw-items-center tw-gap-3">
          <div className="tw-size-8 tw-animate-pulse tw-rounded-full tw-bg-iron-800" />
          <div className="tw-flex-1 tw-space-y-2">
            <div className="tw-h-3 tw-w-28 tw-animate-pulse tw-rounded tw-bg-iron-800" />
            <div className="tw-h-3 tw-w-40 tw-animate-pulse tw-rounded tw-bg-iron-900" />
          </div>
        </div>
        <div className="tw-mt-5 tw-h-5 tw-w-3/4 tw-animate-pulse tw-rounded tw-bg-iron-800" />
        <div className="tw-mt-3 tw-space-y-2">
          {COMMUNITY_CURATIONS_SKELETON_LINE_IDS.slice(0, lines).map(
            (lineId, index) => (
              <div
                key={`community-curations-skeleton-line-${lineId}`}
                className={`tw-h-3 tw-animate-pulse tw-rounded tw-bg-iron-900 ${
                  index === lines - 1 ? "tw-w-2/3" : "tw-w-full"
                }`}
              />
            )
          )}
        </div>
        <div className="tw-mt-5 tw-flex tw-items-center tw-justify-between tw-gap-3">
          <div className="tw-flex tw-items-center tw-gap-2">
            <div className="tw-h-9 tw-w-20 tw-animate-pulse tw-rounded-lg tw-bg-iron-900" />
            <div className="tw-h-9 tw-w-14 tw-animate-pulse tw-rounded-lg tw-bg-iron-900" />
            <div className="tw-size-9 tw-animate-pulse tw-rounded-lg tw-border tw-border-dashed tw-border-iron-700/80 tw-bg-iron-900/30" />
          </div>
          <div className="tw-size-9 tw-animate-pulse tw-rounded-lg tw-bg-iron-900/60" />
        </div>
      </div>
    </div>
  );
}

function CommunityCurationsSkeletonGrid() {
  return (
    <div
      aria-hidden="true"
      className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-2 xl:tw-grid-cols-3"
    >
      {COMMUNITY_CURATIONS_SKELETON_COLUMNS.map((column) => (
        <div
          key={`community-curations-skeleton-column-${column.id}`}
          className={`${column.className} tw-flex-col tw-gap-4`}
        >
          {column.cards.map((card) => (
            <CommunityCurationsSkeletonCard
              key={`community-curations-skeleton-${column.id}-${card.id}`}
              lines={card.lines}
              mediaHeight={card.mediaHeight}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function CommunityCurationsEmptyState({
  title,
  description,
}: {
  readonly title: string;
  readonly description: string;
}) {
  return (
    <div className="tw-rounded-lg tw-border tw-border-dashed tw-border-iron-700 tw-bg-iron-950/70 tw-px-6 tw-py-10 tw-text-center">
      <p className="tw-mb-2 tw-text-base tw-font-semibold tw-text-iron-100">
        {title}
      </p>
      <p className="tw-mb-0 tw-text-sm tw-text-iron-400">{description}</p>
    </div>
  );
}

interface CommunityCurationsProps {
  readonly heightStyle?: CSSProperties | undefined;
  readonly topContent?: ReactNode | undefined;
}

export default function CommunityCurations({
  heightStyle,
  topContent,
}: CommunityCurationsProps = {}) {
  const locale = useBrowserLocale();
  const { isApp } = useDeviceInfo();
  const hasTopContent = Boolean(topContent);
  const { waveViewStyle } = useLayout();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const retainedScreen = usePhoneNavigationScreen();
  const { getPosition } = useScrollPositionContext();
  const [scrollContainer, setScrollContainer] = useState<HTMLElement | null>(
    null
  );
  const initialScrollOffset = usePersistentScrollOffset(
    PROFILE_WAVES_FEED_SCROLL_KEY,
    scrollContainerRef
  );
  const hasRestoredScrollOffsetRef = useRef(initialScrollOffset === 0);
  const resetFreshEntry = useEffectEvent(() => {
    // Explicit Feed entry clears the saved offset; a retained Feed must follow it too.
    if (getPosition(PROFILE_WAVES_FEED_SCROLL_KEY) === 0) {
      hasRestoredScrollOffsetRef.current = true;
      scrollContainerRef.current?.scrollTo({ top: 0 });
    }
  });
  useLayoutEffect(() => {
    if (retainedScreen?.active) resetFreshEntry();
  }, [retainedScreen?.active]);
  const cancelScrollRestore = () => {
    hasRestoredScrollOffsetRef.current = true;
  };
  const {
    allDrops,
    drops,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetching,
    isFetchingNextPage,
    isLoading,
    refetch,
  } = useCommunityCurationsDrops({
    limit: COMMUNITY_CURATIONS_LIMIT,
  });

  const isInitialLoading = isLoading && allDrops.length === 0;
  const hasMorePages = Boolean(hasNextPage) || isFetchingNextPage;
  const shouldShowEmptyState =
    !isInitialLoading && !isError && drops.length === 0 && !hasMorePages;
  const shouldShowMasonry =
    !isInitialLoading && !isError && (drops.length > 0 || hasMorePages);
  const showError = !isInitialLoading && isError;
  const isRetrying = showError && isFetching;
  const waitingForPosts =
    isInitialLoading || (shouldShowMasonry && drops.length === 0);
  const retry = () => {
    // Move focus before Retry is disabled or removed.
    headingRef.current?.focus();
    void refetch({ cancelRefetch: false });
  };
  const handleFetchNextPage = useCallback(async () => {
    await fetchNextPage();
  }, [fetchNextPage]);
  const setScrollContainerElement = useCallback(
    (element: HTMLElement | null) => {
      scrollContainerRef.current = element;
      setScrollContainer(element);
    },
    []
  );

  const restoreScrollOffset = useCallback(
    (contentMeasured = false) => {
      if (hasRestoredScrollOffsetRef.current) return true;
      const element = scrollContainerRef.current;
      if (!element) return false;
      element.scrollTo({ top: initialScrollOffset });
      hasRestoredScrollOffsetRef.current =
        Math.abs(element.scrollTop - initialScrollOffset) <= 1 ||
        (contentMeasured && !hasMorePages);
      return hasRestoredScrollOffsetRef.current;
    },
    [hasMorePages, initialScrollOffset]
  );

  useLayoutEffect(() => {
    if (!shouldShowMasonry || drops.length === 0) {
      // Empty, error and loading states are also complete visible destinations.
      commitWaveNavigationContent("feed");
      return;
    }
    restoreScrollOffset();
  }, [drops.length, restoreScrollOffset, shouldShowMasonry]);

  return (
    <section
      ref={setScrollContainerElement}
      onPointerDownCapture={cancelScrollRestore}
      onWheelCapture={cancelScrollRestore}
      onKeyDownCapture={cancelScrollRestore}
      className="tw-flex tw-min-h-0 tw-w-full tw-flex-grow tw-flex-col tw-overflow-y-auto tw-overflow-x-hidden tw-overscroll-contain tw-px-4 tw-py-8 tw-scrollbar-thin tw-scrollbar-track-iron-900 tw-scrollbar-thumb-iron-600 desktop-hover:hover:tw-scrollbar-thumb-iron-500 sm:tw-px-6 lg:tw-px-8 lg:tw-pt-4"
      style={heightStyle ?? waveViewStyle}
    >
      <div className="tw-mx-auto tw-w-full tw-max-w-6xl">
        {topContent}
        <div className="tw-flex tw-flex-col tw-items-start tw-gap-4 lg:tw-flex-row lg:tw-justify-between">
          <div className="tw-min-w-0 tw-max-w-2xl">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="tw-m-0 tw-text-lg tw-font-bold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 md:tw-text-xl lg:tw-flex lg:tw-min-h-8 lg:tw-items-center touch-only:lg:tw-min-h-11"
            >
              {t(locale, "waves.profileFeed.title")}
            </h1>
            <p className="tw-mb-0 tw-mt-1 tw-text-pretty tw-text-sm tw-text-iron-400">
              {t(locale, "waves.profileFeed.description")}
            </p>
          </div>
          <div className={hasTopContent ? "max-lg:tw-hidden" : undefined}>
            <DiscoverWavesLink returnToProfileFeed={isApp} />
          </div>
        </div>

        <div className="tw-mt-6">
          <div role="status" aria-atomic="true">
            {(waitingForPosts || isRetrying) && (
              <span
                className={
                  isRetrying
                    ? "tw-block tw-py-10 tw-text-center tw-text-iron-100"
                    : "tw-sr-only"
                }
              >
                {t(locale, "common.loading")}
              </span>
            )}
            {showError && !isRetrying && (
              <CommunityCurationsEmptyState
                title={t(locale, "waves.profileFeed.errorTitle")}
                description={t(locale, "waves.profileFeed.errorDescription")}
              />
            )}
            {shouldShowEmptyState && (
              <CommunityCurationsEmptyState
                title={t(locale, "waves.profileFeed.emptyTitle")}
                description={t(locale, "waves.profileFeed.emptyDescription")}
              />
            )}
          </div>
          {showError && (
            <div className="tw-mt-3 tw-flex tw-justify-center">
              <Button
                size="lg"
                className="tw-max-w-full !tw-whitespace-normal tw-break-words"
                disabled={isFetching}
                onClick={retry}
              >
                {t(locale, "common.retry")}
              </Button>
            </div>
          )}
          {isInitialLoading && <CommunityCurationsSkeletonGrid />}

          {shouldShowMasonry && (
            <CommunityCurationsMasonry
              drops={drops}
              fetchNextPage={handleFetchNextPage}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              scrollContainer={scrollContainer}
              restoreScrollOffset={restoreScrollOffset}
            />
          )}
        </div>
      </div>
    </section>
  );
}
