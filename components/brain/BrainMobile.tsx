"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/waves-right-panel";
import { t } from "@/i18n/messages";
import { Capacitor } from "@capacitor/core";
import { closeDropInCurrentUrl } from "@/helpers/waves/close-drop.helpers";
import { useWaveCompetitionsTab } from "@/hooks/competitions/useWaveCompetitionsTab";
import {
  getCompetitionRoute,
  isCompetitionPathname,
  getCompetitionIdFromPathname,
} from "@/helpers/competition.helpers";
import { waveCompetitionTabs } from "@/helpers/default-competition.helpers";
import { MyStreamWaveTab } from "@/types/waves.types";
import {
  useWaveTabPreference,
  rememberHistoryWaveTab,
} from "@/hooks/useWaveTabPreference";
import { useDefaultCompetitionNavigation } from "@/hooks/competitions/useDefaultCompetitionNavigation";
import { useWaveTabNavigation } from "@/hooks/useWaveTabNavigation";
import { getMissingWaveNavigationRoute } from "@/helpers/waves/missing-wave-navigation.helpers";

import type { ReactNode } from "react";
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  m,
  useAnimationControls,
  useIsPresent,
  useReducedMotion,
} from "framer-motion";
import BrainMobileTabs from "./mobile/BrainMobileTabs";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import BrainDesktopDrop from "./BrainDesktopDrop";
import SingleWaveDropLoading from "@/components/waves/drop/SingleWaveDropLoading";
import { singleWaveDropLoader } from "@/components/waves/drop/singleWaveDropLoader";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import { useWaveData } from "@/hooks/useWaveData";
import { useWaveNavigationPhases } from "@/hooks/useWaveTimers";
import { useWave } from "@/hooks/useWave";
import { useWavePollSummary } from "@/hooks/useWaveHasPolls";
import {
  useWaveMetadata,
  useWaveOutcomeVisibility,
} from "@/hooks/waves/useWaveMetadata";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import {
  LazyMemesQuickVoteRuntime,
  useMemesQuickVoteRuntimeLauncher,
} from "./left-sidebar/waves/memes-quick-vote/MemesQuickVoteRuntimeLoader";
import {
  getActiveWaveIdFromUrl,
  getHomeRoute,
  getWaveHomeRoute,
  getWavePathRoute,
} from "@/helpers/navigation.helpers";
import CreateWaveModal from "@/components/waves/create-wave/LazyCreateWaveModal";
import CreateDirectMessageModal from "@/components/waves/create-dm/CreateDirectMessageModal";
import { useExitActiveWave } from "@/components/navigation/useExitActiveWave";
import { useAuth } from "@/components/auth/Auth";
import { useMyStreamOptional } from "@/contexts/wave/MyStreamContext";
import { useClosingDropId } from "@/hooks/useClosingDropId";
import MobileWaveSubwavesBar from "./mobile/MobileWaveSubwavesBar";
import BrainMobileViewContent from "./mobile/BrainMobileViewContent";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import { BrainView } from "./mobile/brainMobileViews";
import { BrainMobileSubmissionRulesContext } from "./mobile/BrainMobileSubmissionRulesContext";
import { useBrainMobileActiveView } from "./mobile/useBrainMobileActiveView";
import {
  DROP_DETAIL_STALE_TIME_MS,
  fetchDropByIdBatched,
  getDropQueryKey,
} from "@/services/api/drop-api";
import { useWaveListSwipeBack } from "./mobile/useWaveListSwipeBack";
import {
  isProfileWavesFeed,
  returnsToProfileWavesFeed,
} from "@/helpers/waves/profile-feed-navigation";
import { SidebarTab } from "./right-sidebar/BrainRightSidebarTypes";
import { WaveContentTabs } from "./right-sidebar/WaveContent";
import { useWaveInformation } from "@/contexts/WaveInformationContext";
import WaveInformationSheet from "./mobile/WaveInformationSheet";
import { useLayout } from "./my-stream/layout/LayoutContext";
import { useNavigationHistoryContext } from "@/contexts/NavigationHistoryContext";
import { useContentTab } from "./ContentTabContext";
import { useOptionalHeaderContext } from "@/contexts/HeaderContext";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";

interface Props {
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
}

interface MobileAboutTabState {
  readonly waveId: string | null;
  readonly activeTab: SidebarTab;
}

const getRestoredWaveView = (
  isApp: boolean,
  waveId: string | null,
  currentWaveView: ReturnType<
    typeof useNavigationHistoryContext
  >["currentWaveView"]
): BrainView | null =>
  isApp && currentWaveView?.waveId === waveId ? currentWaveView.view : null;

// The views that show the open wave take its part in the move to the 6529
// Network; the waves list, the profile feed, messages and notifications
// show drops from many waves, each in its own.
const VIEWS_OF_OTHER_WAVES: ReadonlySet<BrainView> = new Set([
  BrainView.WAVES,
  BrainView.PROFILE_FEED,
  BrainView.MESSAGES,
  BrainView.NOTIFICATIONS,
]);
const isOpenWaveView = (view: BrainView): boolean =>
  !VIEWS_OF_OTHER_WAVES.has(view);

function getWaveTab(view: BrainView): MyStreamWaveTab | undefined {
  const tab =
    view === BrainView.DEFAULT
      ? MyStreamWaveTab.CHAT
      : (view as unknown as MyStreamWaveTab);
  return Object.values(MyStreamWaveTab).includes(tab) ? tab : undefined;
}

const dropOverlayResting = { x: 0, opacity: 1 };
const dropOverlayOffset = { x: 16, opacity: 0 };

function NativeWaveDropOverlay({
  children,
  reduceMotion,
}: {
  readonly children: ReactNode;
  readonly reduceMotion: boolean;
}) {
  const isPresent = useIsPresent();
  return (
    <m.div
      className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1010] tw-bg-[#0d0d0e]"
      data-testid="wave-drop-overlay"
      aria-hidden={isPresent ? undefined : true}
      inert={isPresent ? undefined : true}
      initial={reduceMotion ? false : dropOverlayOffset}
      animate={dropOverlayResting}
      exit={reduceMotion ? dropOverlayResting : dropOverlayOffset}
      transition={
        reduceMotion ? { duration: 0 } : { duration: 0.15, ease: "easeOut" }
      }
    >
      {children}
    </m.div>
  );
}

/** Coordinate app section selection, Wave routes, overlays and shared content. */
const BrainMobileContent: React.FC<Props> = ({ children }) => {
  const locale = useBrowserLocale();

  const router = useRouter();
  const navigateTab = useWaveTabNavigation();
  const information = useWaveInformation();
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense covered by BrainMobile Suspense wrapper
  const currentSearchParams = useSearchParams();
  const currentPathname = usePathname();
  const retainedScreen = usePhoneNavigationScreen();
  const searchParams = retainedScreen?.searchParams ?? currentSearchParams;
  const pathname = retainedScreen?.pathname ?? currentPathname;
  const { isApp } = useDeviceInfo();
  const {
    setActiveContentTab,
    navigateToCompetitionTab,
    cancelPendingCompetitionTab,
  } = useContentTab();
  const requestSubmissionRulesFocus =
    useOptionalHeaderContext()?.requestSubmissionRulesFocus;
  const { rememberTab } = useWaveTabPreference();
  const { currentWaveView, rememberWaveView } = useNavigationHistoryContext();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const { registerRef } = useLayout();
  const { connectedProfile, fetchingProfile } = useAuth();
  const hasAuthenticatedProfile = Boolean(connectedProfile?.handle);
  const quickVote = useMemesQuickVoteRuntimeLauncher();
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const myStream = useMyStreamOptional();
  const requestMainWavesList = myStream?.requestMainWavesList;
  const exitActiveWave = useExitActiveWave();

  const dropId = searchParams.get("drop") ?? undefined;
  const { effectiveDropId, beginClosingDrop } = useClosingDropId(dropId);
  const {
    data: drop,
    error: dropError,
    refetch: refetchDrop,
    isFetching: isDropFetching,
  } = useQuery<ApiDrop>({
    queryKey: getDropQueryKey(effectiveDropId),
    queryFn: () => {
      if (!effectiveDropId) {
        throw new Error("Cannot fetch drop without a drop id");
      }

      return fetchDropByIdBatched(effectiveDropId);
    },
    placeholderData: keepPreviousData,
    enabled: !!effectiveDropId,
    staleTime: DROP_DETAIL_STALE_TIME_MS,
  });
  useEffect(() => {
    if (effectiveDropId) singleWaveDropLoader.preload();
  }, [effectiveDropId]);

  // Use MyStreamContext for waveId to support client-side navigation via pushState
  const waveId = retainedScreen
    ? null
    : (myStream?.activeWave.id ??
      getActiveWaveIdFromUrl({ pathname, searchParams }) ??
      null);
  const { data: wave } = useWaveData({
    waveId: waveId,
    onWaveNotFound: isCompetitionPathname(pathname)
      ? undefined
      : () => {
          const route = getMissingWaveNavigationRoute(waveId);
          if (!route) return;
          const params = route.searchParams;
          params.delete("wave");
          const basePath = getWaveHomeRoute({
            isDirectMessage: route.pathname.startsWith("/messages"),
            isApp,
          });
          const newUrl = params.toString()
            ? `${basePath}?${params.toString()}`
            : basePath || getHomeRoute();
          router.push(newUrl, { scroll: false });
        },
  });

  const { isMemesWave, isCurationWave, isRankWave, isApproveWave } =
    useWave(wave);
  const isCompetitionWave = isRankWave || isApproveWave;
  const { isPending: isWaveMetadataPending } = useWaveMetadata(wave?.id, {
    enabled: isCompetitionWave,
  });
  const outcomesVisible = useWaveOutcomeVisibility(wave);
  const {
    hasCompetitions: hasAvailableCompetitions,
    hideCompetitionsTab,
    activeCount: activeCompetitionCount,
    defaultCompetitionId,
    defaultSelectionEnabled,
  } = useWaveCompetitionsTab(wave);
  useDefaultCompetitionNavigation(wave, true);
  const hasCompetitions =
    hasAvailableCompetitions || isCompetitionPathname(pathname);

  const {
    isReady: phasesReady,
    voting: { isCompleted },
    decisions: { firstDecisionDone },
  } = useWaveNavigationPhases(wave);
  const { hasPolls, isPending: isWavePollsPending } = useWavePollSummary({
    waveId,
    enabled: Boolean(wave),
  });
  const waveNavigationReady =
    !waveId ||
    Boolean(
      wave &&
      phasesReady &&
      !fetchingProfile &&
      !(isCompetitionWave && isWaveMetadataPending) &&
      !isWavePollsPending
    );
  const { activeView, onViewChange: selectView } = useBrainMobileActiveView({
    firstDecisionDone,
    isApp,
    isCompleted,
    hasAuthenticatedProfile,
    isCurationWave,
    isMemesWave,
    isRankWave,
    isApproveWave,
    showOutcomeView: outcomesVisible,
    hasCompetitions,
    hasPolls,
    defaultSelectionEnabled,
    pathname,
    searchParams,
    // Preserve the requested tab until its voting phase can be checked.
    wave: phasesReady ? wave : undefined,
    waveId,
    restoredView: getRestoredWaveView(isApp, waveId, currentWaveView),
  });

  /** Select the shell view and keep explicitly routed Chat content in sync. */
  const selectViewAndContent = useCallback(
    (view: BrainView) => {
      selectView(view);
      if (
        waveId &&
        view === BrainView.DEFAULT &&
        !isCompetitionPathname(pathname)
      ) {
        setActiveContentTab(MyStreamWaveTab.CHAT, { persist: false });
      }
    },
    [pathname, selectView, setActiveContentTab, waveId]
  );

  const selectRoutedCompetitionView = useCallback(
    (selectedWaveId: string, view: BrainView, competitionTab: string) => {
      const selectedId = isCompetitionPathname(pathname)
        ? getCompetitionIdFromPathname(pathname)
        : (searchParams.get("competition") ?? defaultCompetitionId);
      rememberTab(selectedWaveId, view as unknown as MyStreamWaveTab, selectedId);
      const href = selectedId
        ? `${getCompetitionRoute(selectedWaveId, selectedId)}?tab=${competitionTab}`
        : `${getWavePathRoute(selectedWaveId)}?tab=${view.toLowerCase()}`;
      if (navigateToCompetitionTab) {
        navigateToCompetitionTab(
          href,
          view as unknown as MyStreamWaveTab,
          isMemesWave &&
            !isCompetitionPathname(pathname) &&
            competitionTab !== "rules"
        );
      } else {
        navigateTab(href);
      }
    },
    [
      pathname,
      searchParams,
      defaultCompetitionId,
      rememberTab,
      navigateToCompetitionTab,
      isMemesWave,
      navigateTab,
    ]
  );

  const onViewChange = useCallback(
    (view: BrainView) => {
      const competitionTab =
        waveCompetitionTabs[view as unknown as MyStreamWaveTab];
      if (waveId && defaultSelectionEnabled && competitionTab) {
        selectRoutedCompetitionView(waveId, view, competitionTab);
        return;
      }
      cancelPendingCompetitionTab?.();
      selectViewAndContent(view);
      const tab = getWaveTab(view);
      if (waveId && tab !== undefined) {
        rememberTab(waveId, tab);
        rememberHistoryWaveTab(waveId, tab);
      }
      if (isApp && waveId) {
        rememberWaveView({ waveId, view });
      }
      if (
        waveId &&
        isCompetitionPathname(pathname) &&
        view !== BrainView.COMPETITIONS
      ) {
        const competitionId = getCompetitionIdFromPathname(pathname);
        const params = new URLSearchParams({
          tab: tab?.toLowerCase() ?? view.toLowerCase(),
        });
        if (competitionId) params.set("competition", competitionId);
        navigateTab(`${getWavePathRoute(waveId)}?${params}`);
      }
    },
    [
      selectViewAndContent,
      rememberTab,
      isApp,
      waveId,
      rememberWaveView,
      pathname,
      navigateTab,
      cancelPendingCompetitionTab,
      selectRoutedCompetitionView,
      defaultSelectionEnabled,
    ]
  );
  const configurationButtonRef = useRef<HTMLButtonElement>(null);
  const setConfigurationButtonRef = useCallback(
    (element: HTMLButtonElement | null) => {
      configurationButtonRef.current = element;
    },
    []
  );
  const viewSubmissionRules = useCallback(() => {
    // This tab belongs to the persistent shell, so focus survives changes
    // to the routed content when opening submission rules.
    if (waveId) requestSubmissionRulesFocus?.(waveId);
    onViewChange(BrainView.CONFIGURATION);
    configurationButtonRef.current?.focus();
  }, [onViewChange, requestSubmissionRulesFocus, waveId]);
  const viewAnimation = useAnimationControls();
  useEffect(() => {
    // Animate the transition without using the view as the subtree's lifetime.
    // A tab key discarded the shared wave/chat DOM on every native tab visit.
    viewAnimation.set({ opacity: shouldReduceMotion ? 1 : 0.92 });
    void viewAnimation.start({
      opacity: 1,
      transition: shouldReduceMotion
        ? { duration: 0 }
        : { duration: 0.12, ease: "easeOut" },
    });
    return () => viewAnimation.stop();
  }, [activeView, waveId, shouldReduceMotion, viewAnimation]);

  const [aboutTabState, setAboutTabState] = useState<MobileAboutTabState>({
    waveId: null,
    activeTab: SidebarTab.ABOUT,
  });
  const activeAboutTab =
    aboutTabState.waveId === wave?.id
      ? aboutTabState.activeTab
      : SidebarTab.ABOUT;
  const currentWaveId = wave?.id ?? null;
  const onAboutTabChange = useCallback(
    (tab: SidebarTab) => {
      if (!currentWaveId) {
        return;
      }

      setAboutTabState({ waveId: currentWaveId, activeTab: tab });
    },
    [currentWaveId]
  );
  const setInformationTabsRef = useCallback(
    (element: HTMLDivElement | null) => {
      registerRef?.("pinned", element);
    },
    [registerRef]
  );

  const onDropClick = (selectedDrop: ExtendedDrop) => {
    singleWaveDropLoader.preload();
    const params = new URLSearchParams(searchParams.toString() || "");
    params.set("drop", selectedDrop.id);
    params.delete("default");
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const onDropClose = () => {
    if (dropId) {
      beginClosingDrop(dropId);
    }
    closeDropInCurrentUrl();
  };

  const isDropOpen =
    !!effectiveDropId &&
    !!drop &&
    drop.id.toLowerCase() === effectiveDropId.toLowerCase();

  const hasWave = Boolean(waveId);
  const isDirectMessage = pathname.startsWith("/messages/");
  const isProfileFeed = !hasWave && isProfileWavesFeed(pathname, searchParams);
  const canSwipeBackToWaves =
    (retainedScreen?.active ?? true) &&
    isApp &&
    (isProfileFeed ||
      (hasWave && (pathname.startsWith("/waves/") || isDirectMessage))) &&
    dropId === undefined &&
    searchParams.get("create") === null;
  const handleSwipeBackIntent = useCallback(() => {
    if (!isDirectMessage) requestMainWavesList?.();
  }, [isDirectMessage, requestMainWavesList]);
  const handleSwipeBackToWaves = useCallback(() => {
    const input = document.activeElement;
    if (input instanceof HTMLElement) input.blur();
    if (isProfileFeed) {
      // Leaving Feed returns to Waves; leaving its chat returns to Feed.
      if (myStream) myStream.activeWave.set(null);
      else router.push("/waves", { scroll: false });
    } else {
      exitActiveWave(isDirectMessage);
    }
  }, [myStream, router, exitActiveWave, isDirectMessage, isProfileFeed]);
  const swipeRootScreen = returnsToProfileWavesFeed(searchParams)
    ? "feed"
    : "list";
  const swipeBackHandlers = useWaveListSwipeBack({
    enabled: canSwipeBackToWaves,
    edgeSwipeBack: hasWave && Capacitor.getPlatform() === "ios",
    includeHeader: true,
    scope: waveId ?? (isProfileFeed ? "profile-feed" : "root"),
    onIntentStart: handleSwipeBackIntent,
    onSwipeBack: handleSwipeBackToWaves,
    targetScreen: isDirectMessage ? undefined : swipeRootScreen,
  });

  const closeCreateOverlay = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString() || "");
    params.delete("create");
    const base = pathname || getHomeRoute();
    const next = params.toString() ? `${base}?${params.toString()}` : base;
    globalThis.window.history.replaceState(null, "", next);
  }, [pathname, searchParams]);

  const createOverlay = useMemo(() => {
    if (!isApp) return null;
    const createParam = searchParams.get("create");
    if (!createParam) return null;
    if (!connectedProfile) return null;

    if (createParam === "dm") {
      return (
        <CreateDirectMessageModal
          isOpen={true}
          onClose={closeCreateOverlay}
          profile={connectedProfile}
        />
      );
    }

    if (createParam === "wave") {
      return (
        <CreateWaveModal
          isOpen={true}
          onClose={closeCreateOverlay}
          profile={connectedProfile}
        />
      );
    }

    return null;
  }, [isApp, searchParams, connectedProfile, closeCreateOverlay]);

  let dropContent: ReactNode = null;
  if (effectiveDropId) {
    dropContent = isDropOpen ? (
      <BrainDesktopDrop
        drop={{
          type: DropSize.FULL,
          ...drop,
          stableKey: drop.id,
          stableHash: drop.id,
        }}
        onClose={onDropClose}
      />
    ) : (
      <SingleWaveDropLoading
        onClose={onDropClose}
        isError={!!dropError && !isDropFetching}
        onRetry={() => {
          void refetchDrop();
        }}
      />
    );
  }
  const quickVoteRuntimeIntent =
    activeView === BrainView.WAVES && quickVote.shouldMountRuntime
      ? quickVote.runtimeIntent
      : null;

  return (
    <div
      className={`tw-relative tw-flex tw-h-full tw-flex-col ${
        isApp ? "tw-overflow-x-clip tw-bg-[#0d0d0e]" : ""
      }`}
    >
      {createOverlay}
      {isApp ? (
        <LazyMotion features={domAnimation}>
          <AnimatePresence initial={false}>
            {dropContent && (
              <NativeWaveDropOverlay
                key="drop"
                reduceMotion={shouldReduceMotion}
              >
                {dropContent}
              </NativeWaveDropOverlay>
            )}
          </AnimatePresence>
        </LazyMotion>
      ) : (
        dropContent && (
          <div className="tw-absolute tw-inset-0 tw-z-[1010]">
            {dropContent}
          </div>
        )
      )}
      <div
        {...swipeBackHandlers}
        data-testid={
          retainedScreen && !retainedScreen.active
            ? undefined
            : "wave-swipe-surface"
        }
        className={`tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col ${isApp ? "tw-bg-[#0d0d0e]" : ""}`}
        aria-hidden={!!effectiveDropId}
        inert={effectiveDropId ? true : undefined}
      >
        <AnimatePresence>
          {wave &&
            information?.request?.overlay &&
            information.request.waveId === wave.id && (
              <WaveInformationSheet
                key={information.request.id}
                wave={wave}
                onClose={information.close}
              />
            )}
        </AnimatePresence>
        {(hasWave || !isApp) && (
          <BrainMobileTabs
            activeView={activeView}
            onViewChange={onViewChange}
            wave={wave}
            waveActive={hasWave}
            hasPolls={hasPolls}
            hasCompetitions={hasCompetitions}
            hideCompetitionsTab={hideCompetitionsTab}
            hasDefaultCompetition={Boolean(
              searchParams.get("competition") ?? defaultCompetitionId
            )}
            activeCompetitionCount={activeCompetitionCount}
            waveNavigationReady={waveNavigationReady}
            showWavesTab={hydrated}
            showStreamBack={hydrated}
            isApp={isApp}
            onConfigurationButtonRef={setConfigurationButtonRef}
          />
        )}
        {isApp &&
          wave &&
          (activeView === BrainView.ABOUT ? (
            <div ref={setInformationTabsRef}>
              <WaveContentTabs
                activeTab={activeAboutTab}
                setActiveTab={onAboutTabChange}
                maxVisibleTabs={3}
                variant="compactPills"
                aboutTabLabel={t(
                  locale,
                  "waves.sidebar.rightPanel.tabs.overview"
                )}
              />
            </div>
          ) : (
            <MobileWaveSubwavesBar wave={wave} />
          ))}
        <LazyMotion features={domAnimation}>
          <m.div
            key={waveId ?? "root"}
            initial={shouldReduceMotion ? false : { opacity: 0.92 }}
            animate={viewAnimation}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.12, ease: "easeOut" }
            }
            className="tw-relative tw-min-w-0 tw-flex-1"
          >
            <WavesMoveScope
              wave={wave}
              waveId={isOpenWaveView(activeView) ? wave?.id : undefined}
            >
              <BrainMobileViewContent
                activeView={activeView}
                activeWaveId={waveId}
                activeAboutTab={activeAboutTab}
                onAboutTabChange={onAboutTabChange}
                isCurationWave={isCurationWave}
                isMemesWave={isMemesWave}
                isRankWave={isRankWave}
                isApproveWave={isApproveWave}
                hasPolls={hasPolls}
                onDropClick={onDropClick}
                onOpenQuickVote={quickVote.openQuickVote}
                onPrefetchQuickVote={quickVote.prefetchQuickVote}
                wave={wave}
              >
                <BrainMobileSubmissionRulesContext.Provider
                  value={viewSubmissionRules}
                >
                  {children}
                </BrainMobileSubmissionRulesContext.Provider>
              </BrainMobileViewContent>
            </WavesMoveScope>
          </m.div>
        </LazyMotion>
      </div>
      {quickVoteRuntimeIntent === null ? null : (
        <LazyMemesQuickVoteRuntime
          intent={quickVoteRuntimeIntent}
          onIdle={quickVote.resetQuickVoteRuntime}
        />
      )}
    </div>
  );
};

const BrainMobile: React.FC<Props> = ({ children, fallback }) => (
  <Suspense fallback={fallback}>
    <BrainMobileContent>{children}</BrainMobileContent>
  </Suspense>
);

export default BrainMobile;
