"use client";

import type { ReactNode } from "react";
import React, {
  createContext,
  useState,
  useContext,
  useCallback,
  useMemo,
  startTransition,
  useRef,
  useSyncExternalStore,
} from "react";
import { MyStreamWaveTab } from "@/types/waves.types";
import { useCompetitionNavigation } from "@/contexts/CompetitionNavigationContext";
import {
  hasWaveDestination,
  getHistoryWaveTab,
  getRememberedTab,
  rememberHistoryWaveTab,
  useWaveTabPreference,
} from "@/hooks/useWaveTabPreference";
import { usePathname, useSearchParams } from "next/navigation";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import { useWaveTabNavigation } from "@/hooks/useWaveTabNavigation";
import { replaceWaveHistoryEntry } from "@/helpers/waves/wave-tab-shell";
import { useMainStageTabTransition } from "./MainStageTabTransition";
import {
  getCompetitionRoute,
  getCompetitionsRoute,
  isCompetitionPathname,
  getCompetitionIdFromPathname,
} from "@/helpers/competition.helpers";
import {
  getLegacyCompetitionTab,
  getSharedWaveTabRoute,
  waveCompetitionTabs,
} from "@/helpers/default-competition.helpers";
import {
  getWaveIdFromPathname,
  getWavePathRoute,
  getActiveWaveIdFromUrl,
} from "@/helpers/navigation.helpers";

export enum WaveVotingState {
  NOT_STARTED = "NOT_STARTED",
  ONGOING = "ONGOING",
  ENDED = "ENDED",
}

// Define a type for the updateAvailableTabs parameters
type WaveTabParams = {
  waveId: string | null;
  tabsReady?: boolean | undefined;
  isChatWave: boolean;
  hasPolls?: boolean | undefined;
  hasCompetitions?: boolean | undefined;
  hideCompetitionsTab?: boolean | undefined;
  hasCompetitionConfiguration?: boolean | undefined;
  defaultCompetitionId?: string | null | undefined;
  defaultSelectionEnabled?: boolean | undefined;
  hasAuthenticatedProfile: boolean;
  isMemesWave: boolean;
  isCurationWave: boolean;
  isApproveWave?: boolean | undefined;
  votingState: WaveVotingState;
  mainStageOpen?: boolean;
  hasFirstDecisionPassed: boolean;
  transientPreferredTab?: MyStreamWaveTab | null;
};

export interface SetActiveContentTabOptions {
  readonly persist?: boolean;
}

export type SetActiveContentTab = (
  tab: MyStreamWaveTab,
  options?: SetActiveContentTabOptions
) => void;

interface ContentTabContextType {
  openMainStageWaveId?: string | null;
  activeContentTab: MyStreamWaveTab;
  pendingCompetitionTab?: MyStreamWaveTab | undefined;
  navigateToCompetitionTab?: (
    href: string,
    tab: MyStreamWaveTab,
    showPending: boolean
  ) => void;
  cancelPendingCompetitionTab?: () => void;
  setActiveContentTab: SetActiveContentTab;
  availableTabs: MyStreamWaveTab[];
  updateAvailableTabs: (params: WaveTabParams | null) => void;
}

const buildMemesTabs = (
  votingState: WaveVotingState,
  hasFirstDecisionPassed: boolean,
  hasPolls: boolean
) => {
  const tabs: MyStreamWaveTab[] = [MyStreamWaveTab.CHAT];
  if (votingState === WaveVotingState.ENDED) {
    tabs.push(MyStreamWaveTab.SUBMISSIONS);
  } else {
    tabs.push(MyStreamWaveTab.LEADERBOARD);
  }
  if (hasFirstDecisionPassed) {
    tabs.push(MyStreamWaveTab.WINNERS);
  }
  tabs.push(MyStreamWaveTab.MY_VOTES);
  if (hasPolls) {
    tabs.push(MyStreamWaveTab.POLLS);
  }
  tabs.push(MyStreamWaveTab.FAQ);
  return tabs;
};

const buildDefaultTabs = (
  votingState: WaveVotingState,
  hasFirstDecisionPassed: boolean,
  isCurationWave: boolean,
  hasPolls: boolean
) => {
  const tabs: MyStreamWaveTab[] = [MyStreamWaveTab.CHAT];
  if (votingState === WaveVotingState.ENDED) {
    tabs.push(MyStreamWaveTab.SUBMISSIONS);
  } else {
    tabs.push(MyStreamWaveTab.LEADERBOARD);
  }
  if (isCurationWave) {
    tabs.push(MyStreamWaveTab.SALES);
  }
  if (hasFirstDecisionPassed) {
    tabs.push(MyStreamWaveTab.WINNERS);
  }
  tabs.push(MyStreamWaveTab.MY_VOTES);
  if (hasPolls) {
    tabs.push(MyStreamWaveTab.POLLS);
  }
  return tabs;
};

const buildApproveTabs = (isCurationWave: boolean, hasPolls: boolean) => {
  const tabs: MyStreamWaveTab[] = [
    MyStreamWaveTab.CHAT,
    MyStreamWaveTab.LEADERBOARD,
  ];

  if (isCurationWave) {
    tabs.push(MyStreamWaveTab.SALES);
  }

  tabs.push(MyStreamWaveTab.WINNERS);

  tabs.push(MyStreamWaveTab.MY_VOTES);

  if (hasPolls) {
    tabs.push(MyStreamWaveTab.POLLS);
  }

  return tabs;
};

// Create the context with a default value
const ContentTabContext = createContext<ContentTabContextType>({
  activeContentTab: MyStreamWaveTab.CHAT,
  setActiveContentTab: () => {},
  availableTabs: [MyStreamWaveTab.CHAT],
  updateAvailableTabs: () => {},
});

const subscribeToHydration = () => () => {};
const getHydratedSnapshot = () => true;
const getServerHydratedSnapshot = () => false;

// Export a provider component
export const ContentTabProvider: React.FC<{
  children: ReactNode;
  respectCompetitionRoute?: boolean;
  competitionOnly?: boolean;
}> = ({
  children,
  respectCompetitionRoute = true,
  competitionOnly = false,
}) => {
  const currentPathname = usePathname();
  const retainedScreen = usePhoneNavigationScreen();
  const pathname = retainedScreen?.pathname ?? currentPathname;
  const navigateTab = useWaveTabNavigation();
  const currentSearch = useSearchParams();
  const search = retainedScreen?.searchParams ?? currentSearch;
  const { flat, nativeCompetition } = useCompetitionNavigation();
  const isCompetitionRoute =
    respectCompetitionRoute &&
    !competitionOnly &&
    isCompetitionPathname(pathname);
  const routeKey = `${pathname}:${search.get("wave") ?? ""}:${search.get("tab") ?? ""}:${search.get("serialNo") ?? ""}:${search.get("competition") ?? ""}`;
  const routeToken = useMemo(() => Symbol(routeKey), [routeKey]);
  const [optimisticTab, setOptimisticTab] = useMainStageTabTransition();
  const pendingCompetitionTab =
    optimisticTab?.sourceRoute === routeKey ? optimisticTab.tab : undefined;
  const navigateToCompetitionTab = useCallback(
    (href: string, tab: MyStreamWaveTab, showPending: boolean) => {
      if (!showPending) {
        navigateTab(href);
        return;
      }
      startTransition(() => {
        setOptimisticTab({ sourceRoute: routeKey, tab });
        navigateTab(href);
      });
    },
    [navigateTab, routeKey, setOptimisticTab]
  );
  const cancelPendingCompetitionTab = useCallback(() => {
    if (pendingCompetitionTab === undefined) return;
    startTransition(() => {
      setOptimisticTab(null);
      // Restore the current route to supersede the pending push without a
      // second server navigation or an extra history entry.
      replaceWaveHistoryEntry(globalThis.location.href);
    });
  }, [pendingCompetitionTab, setOptimisticTab]);
  const {
    tabs: rememberedTabs,
    tabsRef: tabsByWaveIdRef,
    rememberTab,
  } = useWaveTabPreference(
    competitionOnly ? "legacy_competition_last_tab_by_id" : undefined
  );
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydratedSnapshot,
    getServerHydratedSnapshot
  );
  const routeWaveId = getActiveWaveIdFromUrl({
    pathname,
    searchParams: search,
  });
  const remembered =
    hydrated && routeWaveId && !hasWaveDestination(search)
      ? (getHistoryWaveTab(routeWaveId) ?? rememberedTabs[routeWaveId])
      : undefined;
  const rememberedTab = getRememberedTab(remembered);
  const outcomeLink = ["outcome", "outcomes"].includes(search.get("tab") ?? "");
  const routeTab = competitionOnly
    ? getLegacyCompetitionTab(search.get("tab"))
    : Object.values(MyStreamWaveTab).find(
        (tab) => tab.toLowerCase() === search.get("tab")
      );
  const requestedTab = outcomeLink ? MyStreamWaveTab.CONFIGURATION : routeTab;
  let initialTab = requestedTab ?? rememberedTab ?? MyStreamWaveTab.CHAT;
  if (competitionOnly) initialTab = requestedTab ?? MyStreamWaveTab.LEADERBOARD;
  else if (search.has("serialNo")) initialTab = MyStreamWaveTab.CHAT;
  const [selection, setSelection] = useState({
    routeToken,
    waveId: null as string | null,
    tab: initialTab,
    intentional: false,
  });
  const activeContentTabRaw =
    selection.routeToken === routeToken ? selection.tab : initialTab;
  const [availableTabs, setAvailableTabs] = useState<MyStreamWaveTab[]>([
    initialTab,
  ]);
  const [registeredWaveId, setRegisteredWaveId] = useState<string | null>(null);
  const [openMainStageWaveId, setOpenMainStageWaveId] = useState<string | null>(
    null
  );
  const [registeredTabsReady, setRegisteredTabsReady] = useState(false);
  const currentWaveIdRef = useRef<string | null>(null);
  const defaultCompetitionRef = useRef<{
    id: string | null;
    enabled: boolean;
    isMemesWave: boolean;
  }>({ id: null, enabled: false, isMemesWave: false });
  const [hideCompetitionsTab, setHideCompetitionsTab] = useState(false);
  const recordedRouteRef = useRef<symbol | null>(null);
  const transientTabOverrideRef = useRef<{
    waveId: string;
    tab: MyStreamWaveTab;
  } | null>(null);

  const setActiveTabInternal = useCallback(
    (tab: MyStreamWaveTab, intentional = false) => {
      setSelection({
        routeToken,
        waveId: currentWaveIdRef.current,
        tab,
        intentional,
      });
    },
    [routeToken]
  );

  // Function to determine which tabs are available based on wave state
  // Now accepts a params object or null
  const updateAvailableTabs = useCallback(
    (params: WaveTabParams | null) => {
      if (!params) {
        setAvailableTabs([initialTab]);
        setRegisteredWaveId(null);
        setOpenMainStageWaveId(null);
        setRegisteredTabsReady(false);
        currentWaveIdRef.current = null;
        transientTabOverrideRef.current = null;
        setActiveTabInternal(initialTab);
        return;
      }

      const {
        waveId,
        tabsReady = true,
        isChatWave,
        hasPolls = false,
        hasCompetitions = false,
        hideCompetitionsTab: hideCollection = false,
        hasCompetitionConfiguration = false,
        defaultCompetitionId = null,
        defaultSelectionEnabled = false,
        isMemesWave,
        isCurationWave,
        isApproveWave = false,
        votingState,
        hasFirstDecisionPassed,
        transientPreferredTab,
      } = params;

      let tabs: MyStreamWaveTab[];
      if (isChatWave) {
        tabs = [MyStreamWaveTab.CHAT];
        if (hasPolls) {
          tabs.push(MyStreamWaveTab.POLLS);
        }
      } else if (isApproveWave) {
        tabs = buildApproveTabs(isCurationWave, hasPolls);
      } else if (isMemesWave) {
        tabs = buildMemesTabs(votingState, hasFirstDecisionPassed, hasPolls);
      } else {
        tabs = buildDefaultTabs(
          votingState,
          hasFirstDecisionPassed,
          isCurationWave,
          hasPolls
        );
      }

      if (hasCompetitions && !hideCollection) {
        tabs.push(MyStreamWaveTab.COMPETITIONS);
      }

      if (isChatWave && defaultCompetitionId) {
        tabs.push(
          MyStreamWaveTab.LEADERBOARD,
          MyStreamWaveTab.WINNERS,
          MyStreamWaveTab.MY_VOTES
        );
      }

      if (competitionOnly) {
        tabs = tabs.filter(
          (tab) =>
            tab !== MyStreamWaveTab.CHAT &&
            tab !== MyStreamWaveTab.COMPETITIONS &&
            tab !== MyStreamWaveTab.POLLS
        );
      }
      if (hasCompetitionConfiguration) tabs.push(MyStreamWaveTab.CONFIGURATION);

      if (
        transientTabOverrideRef.current !== null &&
        transientTabOverrideRef.current.waveId !== waveId
      ) {
        transientTabOverrideRef.current = null;
      }

      if (
        waveId !== null &&
        transientPreferredTab !== null &&
        transientPreferredTab !== undefined &&
        tabs.includes(transientPreferredTab)
      ) {
        transientTabOverrideRef.current = {
          waveId,
          tab: transientPreferredTab,
        };
      }

      setAvailableTabs(tabs);
      setRegisteredWaveId(waveId ?? null);
      setOpenMainStageWaveId(params.mainStageOpen ? waveId : null);
      setRegisteredTabsReady(tabsReady);
      setHideCompetitionsTab(hideCollection);
      currentWaveIdRef.current = waveId ?? null;
      defaultCompetitionRef.current = {
        id: defaultCompetitionId,
        enabled: defaultSelectionEnabled,
        isMemesWave,
      };

      const transientTab =
        waveId !== null && transientTabOverrideRef.current?.waveId === waveId
          ? transientTabOverrideRef.current.tab
          : null;

      if (transientTab !== null && tabs.includes(transientTab)) {
        // URL cleanup must preserve this message visit without replacing the
        // wave's remembered ordinary-entry preference.
        if (waveId) rememberHistoryWaveTab(waveId, transientTab);
        setActiveTabInternal(transientTab);
        return;
      }
      if (transientTab !== null) {
        transientTabOverrideRef.current = null;
      }

      const competitionId = getCompetitionIdFromPathname(pathname);
      const routeTab = getLegacyCompetitionTab(
        search.get("tab") ?? "leaderboard"
      );
      if (
        flat &&
        waveId &&
        competitionId &&
        routeTab !== undefined &&
        tabs.includes(routeTab) &&
        recordedRouteRef.current !== routeToken
      ) {
        recordedRouteRef.current = routeToken;
        rememberTab(waveId, routeTab, competitionId);
      }
      if (
        waveId &&
        !isCompetitionRoute &&
        !hasWaveDestination(search) &&
        getHistoryWaveTab(waveId) === undefined
      ) {
        const saved = getRememberedTab(tabsByWaveIdRef.current[waveId]);
        if (
          (saved === undefined || tabsReady) &&
          !(
            defaultSelectionEnabled &&
            saved !== undefined &&
            waveCompetitionTabs[saved] !== undefined &&
            (tabs.includes(saved) ||
              (saved === MyStreamWaveTab.LEADERBOARD &&
                tabs.includes(MyStreamWaveTab.SUBMISSIONS)))
          )
        ) {
          let validTab = MyStreamWaveTab.CHAT;
          if (saved !== undefined && tabs.includes(saved)) validTab = saved;
          else if (
            saved === MyStreamWaveTab.LEADERBOARD &&
            tabs.includes(MyStreamWaveTab.SUBMISSIONS)
          )
            validTab = MyStreamWaveTab.SUBMISSIONS;
          rememberHistoryWaveTab(waveId, validTab);
        }
      }

      if (!competitionOnly) {
        // Loading can register more tabs later. Preserve deliberate choices,
        // but do not let an initial fallback erase a remembered valid section.
        setSelection((current) => {
          const remembered =
            getHistoryWaveTab(waveId ?? undefined) ??
            (waveId ? tabsByWaveIdRef.current[waveId] : undefined);
          const savedTab = getRememberedTab(remembered);
          const hasDestination = hasWaveDestination(search);
          let tab = MyStreamWaveTab.CHAT;
          // Show the intended section while its competition identity is resolved.
          // Its content supplies a section-specific loading state until navigation.
          if (
            !hasDestination &&
            savedTab !== undefined &&
            (typeof remembered === "string" || defaultSelectionEnabled)
          ) {
            if (tabs.includes(savedTab) || !tabsReady) tab = savedTab;
            else if (
              savedTab === MyStreamWaveTab.LEADERBOARD &&
              tabs.includes(MyStreamWaveTab.SUBMISSIONS)
            )
              tab = MyStreamWaveTab.SUBMISSIONS;
          }
          const intentional =
            current.routeToken === routeToken &&
            current.waveId === waveId &&
            current.intentional;
          if (intentional) {
            if (tabs.includes(current.tab)) tab = current.tab;
            else if (
              current.tab === MyStreamWaveTab.LEADERBOARD &&
              tabs.includes(MyStreamWaveTab.SUBMISSIONS)
            )
              tab = MyStreamWaveTab.SUBMISSIONS;
          }
          return { routeToken, waveId, tab, intentional };
        });
        return;
      }
      const storedTab = getRememberedTab(
        waveId ? tabsByWaveIdRef.current[waveId] : undefined
      );
      const nextTab =
        storedTab !== undefined && tabs.includes(storedTab)
          ? storedTab
          : (tabs[0] ?? initialTab);

      setActiveTabInternal(nextTab);
    },
    [
      competitionOnly,
      initialTab,
      routeToken,
      search,
      setActiveTabInternal,
      tabsByWaveIdRef,
      flat,
      pathname,
      isCompetitionRoute,
      rememberTab,
    ]
  );

  const navigateToTab = useCallback(
    (tab: MyStreamWaveTab, waveId: string | null) => {
      if (waveId && competitionOnly) {
        const params = new URLSearchParams(search.toString());
        params.delete("default");
        params.set("tab", waveCompetitionTabs[tab] ?? tab.toLowerCase());
        navigateTab(`${pathname}?${params}`);
      }
      const competitionTab = waveCompetitionTabs[tab];
      if (isCompetitionRoute && tab === MyStreamWaveTab.COMPETITIONS) {
        // The explicit route remains authoritative while wave data registers.
        const selectedWaveId = getWaveIdFromPathname(pathname);
        if (selectedWaveId) {
          navigateTab(getCompetitionsRoute(selectedWaveId));
          return true;
        }
      }
      if (
        waveId &&
        !competitionOnly &&
        competitionTab &&
        defaultCompetitionRef.current.enabled
      ) {
        const selectedId =
          getCompetitionIdFromPathname(pathname) ??
          search.get("competition") ??
          defaultCompetitionRef.current.id;
        const target = selectedId
          ? `${getCompetitionRoute(waveId, selectedId)}?tab=${competitionTab}`
          : `${getWavePathRoute(waveId)}?tab=${tab.toLowerCase()}`;
        navigateToCompetitionTab(
          target,
          tab,
          defaultCompetitionRef.current.isMemesWave &&
            !isCompetitionRoute &&
            competitionTab !== "rules"
        );
        return true;
      }
      if (isCompetitionRoute && tab !== MyStreamWaveTab.COMPETITIONS) {
        const target = getSharedWaveTabRoute(pathname, tab);
        if (target) navigateTab(target);
      }
      if (
        waveId &&
        !competitionOnly &&
        !isCompetitionRoute &&
        (search.has("tab") || defaultCompetitionRef.current.enabled)
      ) {
        const params = new URLSearchParams(search.toString());
        params.delete("default");
        params.set("tab", tab.toLowerCase());
        navigateTab(`${pathname}?${params}`, "replace");
      }
      return false;
    },
    [
      competitionOnly,
      isCompetitionRoute,
      pathname,
      navigateTab,
      navigateToCompetitionTab,
      search,
    ]
  );

  // Wrapper for setActiveContentTab that validates the tab
  const setActiveContentTab = useCallback(
    (tab: MyStreamWaveTab, options?: SetActiveContentTabOptions) => {
      const isVisibleCollectionTab =
        isCompetitionRoute && tab === MyStreamWaveTab.COMPETITIONS;
      if (!availableTabs.includes(tab) && !isVisibleCollectionTab) {
        // Keep unavailable selections inside the current view's tabs.
        transientTabOverrideRef.current = null;
        setActiveTabInternal(
          competitionOnly
            ? (availableTabs[0] ?? initialTab)
            : MyStreamWaveTab.CHAT
        );
        return;
      }
      const waveId = currentWaveIdRef.current;
      if (options?.persist === false) rememberHistoryWaveTab(waveId, tab);
      // Routed tabs become interactive in their destination layout. Selecting
      // them here first exposes a temporary view that navigation will unmount.
      if (waveId && options?.persist !== false) {
        const competitionId = waveCompetitionTabs[tab]
          ? (getCompetitionIdFromPathname(pathname) ??
            search.get("competition") ??
            defaultCompetitionRef.current.id)
          : null;
        rememberTab(waveId, tab, competitionId);
      }
      if (navigateToTab(tab, waveId)) return;
      cancelPendingCompetitionTab();
      setActiveTabInternal(tab, true);
      if (options?.persist !== false) rememberHistoryWaveTab(waveId, tab);
      if (options?.persist === false) {
        transientTabOverrideRef.current =
          waveId === null ? null : { waveId, tab };
        return;
      }
      transientTabOverrideRef.current = null;
    },
    [
      availableTabs,
      setActiveTabInternal,
      rememberTab,
      pathname,
      search,
      navigateToTab,
      cancelPendingCompetitionTab,
      competitionOnly,
      initialTab,
      isCompetitionRoute,
    ]
  );

  let activeContentTab = activeContentTabRaw;
  if (
    !competitionOnly &&
    !isCompetitionRoute &&
    search.get("serialNo") === null &&
    !hasWaveDestination(search) &&
    rememberedTab !== undefined &&
    (registeredWaveId !== routeWaveId || !registeredTabsReady) &&
    !(selection.routeToken === routeToken && selection.intentional)
  )
    activeContentTab = rememberedTab;
  if (isCompetitionRoute) {
    activeContentTab = MyStreamWaveTab.COMPETITIONS;
    if (flat) {
      const tab =
        nativeCompetition && search.get("edit") === "1"
          ? "rules"
          : (search.get("tab") ?? "leaderboard");
      let mapped = getLegacyCompetitionTab(tab);
      if (
        mapped === MyStreamWaveTab.LEADERBOARD &&
        availableTabs.includes(MyStreamWaveTab.SUBMISSIONS)
      )
        mapped = MyStreamWaveTab.SUBMISSIONS;
      // Honor canonical links while the wave is loading; apply its gates after registration.
      if (mapped !== undefined) {
        const fallback = availableTabs.includes(MyStreamWaveTab.SUBMISSIONS)
          ? MyStreamWaveTab.SUBMISSIONS
          : MyStreamWaveTab.LEADERBOARD;
        activeContentTab =
          registeredWaveId !== getWaveIdFromPathname(pathname) ||
          availableTabs.includes(mapped)
            ? mapped
            : fallback;
      }
    }
  } else if (
    (competitionOnly || search.get("serialNo") === null) &&
    requestedTab !== undefined &&
    (registeredWaveId !== routeWaveId ||
      !registeredTabsReady ||
      availableTabs.includes(requestedTab) ||
      (hideCompetitionsTab && requestedTab === MyStreamWaveTab.COMPETITIONS))
  ) {
    activeContentTab = requestedTab;
  }
  const visibleTabs = useMemo(() => {
    const collectionReady =
      registeredWaveId === routeWaveId && !hideCompetitionsTab;
    const tabs = collectionReady
      ? [...availableTabs]
      : availableTabs.filter((tab) => tab !== MyStreamWaveTab.COMPETITIONS);
    if (!isCompetitionRoute) return tabs;
    if (collectionReady && !tabs.includes(MyStreamWaveTab.COMPETITIONS)) {
      tabs.splice(
        tabs.indexOf(MyStreamWaveTab.CHAT) + 1,
        0,
        MyStreamWaveTab.COMPETITIONS
      );
    }
    return tabs;
  }, [
    availableTabs,
    isCompetitionRoute,
    hideCompetitionsTab,
    registeredWaveId,
    routeWaveId,
  ]);

  // Memoize the context value to prevent unnecessary re-renders
  const contextValue = useMemo(
    () => ({
      activeContentTab,
      openMainStageWaveId,
      pendingCompetitionTab,
      navigateToCompetitionTab,
      cancelPendingCompetitionTab,
      setActiveContentTab,
      availableTabs: visibleTabs,
      updateAvailableTabs,
    }),
    [
      activeContentTab,
      openMainStageWaveId,
      pendingCompetitionTab,
      navigateToCompetitionTab,
      cancelPendingCompetitionTab,
      setActiveContentTab,
      visibleTabs,
      updateAvailableTabs,
    ]
  );

  return (
    <ContentTabContext.Provider value={contextValue}>
      {children}
    </ContentTabContext.Provider>
  );
};

// Export a hook for using the context
export const useContentTab = () => useContext(ContentTabContext);
