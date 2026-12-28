"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import IconButton from "@/components/utils/button/IconButton";

import { useAuth } from "@/components/auth/Auth";
import { UNDERLINE_TAB_INDICATOR_CLASSES } from "@/components/common/underlineTabStyles";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { isOwnProfileRoute } from "@/helpers/ProfileHelpers";
import { useIdentity } from "@/hooks/useIdentity";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  faChevronLeft,
  faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import UserPageTab from "./UserPageTab";
import {
  DEFAULT_USER_PAGE_TAB,
  getUserPageTabs,
  USER_PAGE_TAB_IDS,
  type UserPageTabKey,
  type UserPageVisibilityContext,
  getUserPageTabByRoute,
} from "./userTabs.config";
import {
  shouldDelayUserPageBrainRedirect,
  shouldDelayUserPageOwnerTabRedirect,
} from "./userPageBrainAccess";
import { getUserProfileTabsMessage } from "./user-tabs.messages";
import { useUserPageTabFallbackRedirect } from "./useUserPageTabFallbackRedirect";
import { useUserPageTabIndicator } from "./useUserPageTabIndicator";
import { useUserPageNavigation } from "./UserPageNavigation";
import useDeviceInfo from "@/hooks/useDeviceInfo";

const DEFAULT_TAB = DEFAULT_USER_PAGE_TAB;

const resolveTabFromPath = (pathname: string): UserPageTabKey => {
  const segments = pathname.split("/").filter(Boolean);
  const routeSegment = segments[1] ?? "";
  const match = getUserPageTabByRoute(routeSegment);
  return match?.id ?? DEFAULT_TAB;
};

export default function UserPageTabs({
  initialProfile,
}: {
  readonly initialProfile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const pathname = usePathname();
  const { isApp } = useDeviceInfo();
  const navigation = useUserPageNavigation();
  const params = useParams();
  const handleOrWallet = params["user"]?.toString() ?? "";
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();
  const isClientHydrated = useHasHydrated();
  // Subscriptions is omitted from the server HTML and the first hydration
  // render, then stays hidden in the native iOS app.
  const { hideNftPurchasing, shouldRedirect: mayRedirectFromHiddenTab } =
    useNftPurchasingVisibility();
  const { showWaves, connectedProfile, fetchingProfile } = useAuth();
  const { address, connectionState } = useSeizeConnectContext();
  const { profile: viewedProfile } = useIdentity({
    handleOrWallet,
    initialProfile,
  });
  const resolvedViewedProfile = viewedProfile ?? initialProfile;

  const isOwnProfile = useMemo(() => {
    return (
      isClientHydrated &&
      isOwnProfileRoute({ connectedProfile, handleOrWallet })
    );
  }, [connectedProfile, handleOrWallet, isClientHydrated]);

  const hasProfileWave = Boolean(resolvedViewedProfile.profile_wave_id);

  const visibilityContext = useMemo<UserPageVisibilityContext>(
    () => ({
      showWaves: isClientHydrated && showWaves,
      hasProfileWave,
      hideSubscriptions: hideNftPurchasing,
      isOwnProfile,
    }),
    [
      hasProfileWave,
      hideNftPurchasing,
      isClientHydrated,
      isOwnProfile,
      showWaves,
    ]
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const contentContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const { activeIndicator, updateActiveIndicator } =
    useUserPageTabIndicator(contentContainerRef);

  const resolvedTabFromPath = useMemo<UserPageTabKey>(
    () => resolveTabFromPath(pathname),
    [pathname]
  );

  const shouldSuppressBrainRedirect =
    resolvedTabFromPath === USER_PAGE_TAB_IDS.BRAIN &&
    shouldDelayUserPageBrainRedirect({
      address,
      connectedProfile,
      connectionState,
      fetchingProfile,
      isClientHydrated,
    });
  const preserveBrainTabWhileAccessLoads = shouldSuppressBrainRedirect;
  const resolvedTabNeedsOwnership =
    resolvedTabFromPath === USER_PAGE_TAB_IDS.PROXY;
  const shouldSuppressOwnerTabRedirect =
    resolvedTabNeedsOwnership &&
    shouldDelayUserPageOwnerTabRedirect({
      connectedProfile,
      connectionState,
      fetchingProfile,
      isClientHydrated,
    });
  const preserveOwnerTabWhileOwnershipLoads = shouldSuppressOwnerTabRedirect;
  // A Subscriptions deep link stays put while the tab is only hidden because
  // the platform or country is not known yet: before hydration, and on iOS
  // until the country check settles. A restricted result still redirects.
  const shouldSuppressSubscriptionsRedirect =
    resolvedTabFromPath === USER_PAGE_TAB_IDS.SUBSCRIPTIONS &&
    hideNftPurchasing &&
    !mayRedirectFromHiddenTab;

  const visibleTabs = useMemo(
    () =>
      getUserPageTabs(locale).filter((tab) => {
        if (
          preserveOwnerTabWhileOwnershipLoads &&
          tab.id === resolvedTabFromPath
        ) {
          return true;
        }

        if (
          preserveBrainTabWhileAccessLoads &&
          tab.id === USER_PAGE_TAB_IDS.BRAIN
        ) {
          return true;
        }

        return tab.isVisible ? tab.isVisible(visibilityContext) : true;
      }),
    [
      locale,
      preserveBrainTabWhileAccessLoads,
      preserveOwnerTabWhileOwnershipLoads,
      resolvedTabFromPath,
      visibilityContext,
    ]
  );

  const resolvedTabIsVisible = useMemo(
    () => visibleTabs.some((tab) => tab.id === resolvedTabFromPath),
    [resolvedTabFromPath, visibleTabs]
  );

  const resolvedActiveTab = useMemo<UserPageTabKey>(() => {
    // While the redirect is deferred the URL stays on the hidden tab, so no
    // other tab is highlighted as current.
    if (resolvedTabIsVisible || shouldSuppressSubscriptionsRedirect) {
      return resolvedTabFromPath;
    }

    const firstVisibleTab = visibleTabs[0]?.id;
    // Note: If no tabs are visible, defaults to DEFAULT_TAB.
    // This is safe since rendering iterates visibleTabs (which would be empty).
    return firstVisibleTab ?? DEFAULT_TAB;
  }, [
    resolvedTabFromPath,
    resolvedTabIsVisible,
    shouldSuppressSubscriptionsRedirect,
    visibleTabs,
  ]);
  const activeTab = navigation?.pendingTab ?? resolvedActiveTab;

  useUserPageTabFallbackRedirect({
    handleOrWallet,
    isRedirectSuppressed:
      shouldSuppressBrainRedirect ||
      shouldSuppressOwnerTabRedirect ||
      shouldSuppressSubscriptionsRedirect,
    pathname,
    resolvedTabIsVisible,
    searchString,
    visibleTabs,
  });

  const checkScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const { scrollLeft, scrollWidth, clientWidth } = container;
    setCanScrollLeft(scrollLeft > 0);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
  }, []);

  // Once the row has its final tabs, the active one is on screen: a page
  // opened on a tab far along the row doesn't leave it scrolled off.
  const showActiveTab = useCallback(() => {
    const container = scrollContainerRef.current;
    const active = container?.querySelector<HTMLElement>(
      '[aria-current="page"]'
    );
    if (!container || !active) return;
    const row = container.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    if (tab.left >= row.left && tab.right <= row.right) return;
    container.scrollBy({
      left: tab.left - row.left - (row.width - tab.width) / 2,
      behavior: "instant",
    });
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const contentContainer = contentContainerRef.current;
    if (!container) return;

    const tabs = container.closest("nav");
    const scope = tabs?.parentElement;
    const updateTabsLayout = () => {
      checkScroll();
      updateActiveIndicator();
      if (tabs && scope) {
        const top = Number.parseFloat(getComputedStyle(tabs).top) || 0;
        scope.style.setProperty(
          "--profile-tabs-bottom",
          `${top + tabs.getBoundingClientRect().height}px`
        );
      }
    };
    updateTabsLayout();
    container.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", updateTabsLayout);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateTabsLayout);

      resizeObserver.observe(container);
      if (contentContainer) {
        resizeObserver.observe(contentContainer);
      }
    }

    return () => {
      container.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", updateTabsLayout);
      resizeObserver?.disconnect();
      scope?.style.removeProperty("--profile-tabs-bottom");
    };
  }, [checkScroll, updateActiveIndicator, isApp]);

  useEffect(() => {
    if (!visibleTabs.length) return;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        showActiveTab();
        checkScroll();
        updateActiveIndicator();
      });
    });
  }, [
    activeTab,
    checkScroll,
    showActiveTab,
    updateActiveIndicator,
    visibleTabs,
  ]);

  const scrollLeft = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollBy({
      left: -150,
      behavior: globalThis.matchMedia("(prefers-reduced-motion: reduce)")
        .matches
        ? "instant"
        : "smooth",
    });
  };

  const scrollRight = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollBy({
      left: 150,
      behavior: globalThis.matchMedia("(prefers-reduced-motion: reduce)")
        .matches
        ? "instant"
        : "smooth",
    });
  };

  return (
    <nav
      aria-label={getUserProfileTabsMessage(
        "user.profile.tabs.navigationLabel",
        locale
      )}
      className={`tw-sticky tw-z-40 tw-mt-4 tw-overflow-hidden tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 tw-bg-black ${isApp ? "tw-top-[env(safe-area-inset-top,0px)]" : "tw-top-0 lg:tw-relative lg:tw-z-auto lg:tw-mb-10"}`}
    >
      <div
        ref={scrollContainerRef}
        data-profile-tabs-scroll
        className="tw-w-full tw-overflow-x-auto tw-overflow-y-hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:tw-hidden"
      >
        <div
          ref={contentContainerRef}
          className="tw-relative -tw-mb-px tw-flex tw-min-w-max tw-gap-x-5 lg:tw-gap-x-6"
        >
          {visibleTabs.map((tabConfig) => (
            <UserPageTab
              key={tabConfig.id}
              tab={tabConfig}
              activeTabId={activeTab}
            />
          ))}
          <span
            aria-hidden="true"
            className={UNDERLINE_TAB_INDICATOR_CLASSES}
            style={{
              opacity: activeIndicator.visible ? 1 : 0,
              transform: `translate3d(${activeIndicator.left}px, 0, 0) scaleX(${activeIndicator.width})`,
            }}
          />
        </div>
      </div>
      {canScrollLeft && (
        <>
          <div
            className={`${isApp ? "tw-hidden" : "tw-hidden lg:tw-block"} tw-pointer-events-none tw-absolute tw-bottom-0 tw-left-0 tw-top-0 tw-z-10 tw-w-16 tw-bg-gradient-to-r tw-from-black tw-via-black/40 tw-to-black/0`}
          />
          <IconButton
            onClick={scrollLeft}
            aria-label={getUserProfileTabsMessage(
              "user.profile.tabs.scrollLeft",
              locale
            )}
            type="submit"
            layout="scroll-profile"
            className={isApp ? "tw-hidden" : "tw-left-0 tw-hidden lg:tw-flex"}
          >
            <FontAwesomeIcon
              icon={faChevronLeft}
              className="tw-h-3.5 tw-w-3.5 tw-text-iron-400 tw-transition-colors tw-duration-150 tw-ease-out group-hover:tw-text-iron-200"
            />
          </IconButton>
        </>
      )}
      {canScrollRight && (
        <>
          <div
            className={`${isApp ? "tw-hidden" : "tw-hidden lg:tw-block"} tw-pointer-events-none tw-absolute tw-bottom-0 tw-right-0 tw-top-0 tw-z-10 tw-w-16 tw-bg-gradient-to-l tw-from-black tw-via-black/40 tw-to-black/0`}
          />
          <IconButton
            onClick={scrollRight}
            aria-label={getUserProfileTabsMessage(
              "user.profile.tabs.scrollRight",
              locale
            )}
            type="submit"
            layout="scroll-profile"
            className={isApp ? "tw-hidden" : "tw-right-0 tw-hidden lg:tw-flex"}
          >
            <FontAwesomeIcon
              icon={faChevronRight}
              className="tw-h-3.5 tw-w-3.5 tw-text-iron-400 tw-transition-colors tw-duration-150 tw-ease-out group-hover:tw-text-iron-200"
            />
          </IconButton>
        </>
      )}
    </nav>
  );
}
