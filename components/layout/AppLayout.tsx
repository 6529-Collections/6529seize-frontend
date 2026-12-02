"use client";

import dynamic from "next/dynamic";
import { getPhoneNavigationRoute } from "@/helpers/waves/phone-navigation-route";
import type { CSSProperties, ReactNode } from "react";
import { lazy, Suspense, useCallback, useMemo, useRef } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { isUserProfilePage } from "../user/layout/userTabs.config";
import BottomNavigation from "../navigation/BottomNavigation";
import { getActiveViewFromUrl } from "../navigation/ViewContext";
import BrainMobileWaves from "../brain/mobile/BrainMobileWaves";
import {
  getWaveNavigationScreen,
  useWaveNavigationTransition,
} from "../brain/mobile/useWaveNavigationTransition";
import { useLayout } from "../brain/my-stream/layout/LayoutContext";
import HeaderPlaceholder from "../header/HeaderPlaceholder";
import MessagesRouteLoading from "../messages/MessagesRouteLoading";
import { useHeaderContext } from "@/contexts/HeaderContext";
import { useDeepLinkNavigation } from "@/hooks/useDeepLinkNavigation";
import { useEditingDrop } from "@/contexts/EditingDropContext";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useNativeKeyboard } from "@/hooks/useNativeKeyboard";
import PullToRefresh from "../providers/PullToRefresh";
import {
  getActiveWaveIdFromUrl,
  hidesMobileBottomNavigation,
} from "@/helpers/navigation.helpers";
import { PULL_TO_REFRESH_TRANSFORM_ROOT_ATTRIBUTE } from "@/helpers/pull-to-refresh.helpers";
import {
  LazyMemesQuickVoteRuntime,
  useMemesQuickVoteRuntimeLauncher,
} from "../brain/left-sidebar/waves/memes-quick-vote/MemesQuickVoteRuntimeLoader";

const PhoneNavigationStack = lazy(
  () => import("@/components/mobile-navigation/PhoneNavigationStack")
);

const TouchDeviceHeader = dynamic(() => import("../header/AppHeader"), {
  ssr: false,
  loading: () => <HeaderPlaceholder />,
});

interface Props {
  readonly children: ReactNode;
}

const STREAM_ROUTE_LOADING_BOTTOM_RESERVE =
  "--stream-route-loading-bottom-reserve";
const STREAM_ROUTE_LOADING_HEADER_RESERVE =
  "--stream-route-loading-header-reserve";
const BOTTOM_NAV_RESERVE = "104px";
// Matches HeaderPlaceholder's default shell before LayoutContext measures it.
const STREAM_ROUTE_LOADING_HEADER_FALLBACK_RESERVE = "100px";

type StreamRouteLoadingReserveStyle = CSSProperties & {
  readonly [STREAM_ROUTE_LOADING_BOTTOM_RESERVE]:
    | "0px"
    | typeof BOTTOM_NAV_RESERVE;
  readonly [STREAM_ROUTE_LOADING_HEADER_RESERVE]: string;
};

const streamRouteLoadingReserveVisibleStyle: StreamRouteLoadingReserveStyle = {
  [STREAM_ROUTE_LOADING_BOTTOM_RESERVE]: BOTTOM_NAV_RESERVE,
  [STREAM_ROUTE_LOADING_HEADER_RESERVE]:
    STREAM_ROUTE_LOADING_HEADER_FALLBACK_RESERVE,
};

const BrainMobileMessages = dynamic(
  () => import("../brain/mobile/BrainMobileMessages"),
  {
    loading: () => <MessagesRouteLoading />,
  }
);

const contentOwnsBottomNavClearance = ({
  activeView,
  pathname,
}: {
  readonly activeView: string | null;
  readonly pathname: string | null | undefined;
}): boolean => {
  if (activeView === "waves" || activeView === "messages") {
    return true;
  }

  return (
    pathname === "/waves" ||
    pathname === "/messages" ||
    pathname === "/notifications"
  );
};

function WavesQuickVoteView() {
  const quickVote = useMemesQuickVoteRuntimeLauncher();

  return (
    <>
      <BrainMobileWaves
        onOpenQuickVote={quickVote.openQuickVote}
        onPrefetchQuickVote={quickVote.prefetchQuickVote}
      />
      {quickVote.shouldMountRuntime && quickVote.runtimeIntent && (
        <LazyMemesQuickVoteRuntime
          intent={quickVote.runtimeIntent}
          onIdle={quickVote.resetQuickVoteRuntime}
        />
      )}
    </>
  );
}

function AppLayoutFallback({ children }: Props) {
  return (
    <div
      className="tw-overflow-auto"
      style={streamRouteLoadingReserveVisibleStyle}
    >
      <HeaderPlaceholder />
      <main>{children}</main>
      <div className="tw-h-[104px] tw-w-full" />
    </div>
  );
}

function AppLayoutContent({ children }: Props) {
  useDeepLinkNavigation();
  const { isViewportLocked, registerRef, spaces } = useLayout();
  const { setHeaderRef } = useHeaderContext();
  const headerRef = useRef<HTMLDivElement | null>(null);
  const pullContentRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();
  const params = useParams();
  const hasProfileShell = isUserProfilePage(pathname, params["user"]);
  // This content-height wrapper is not a scrollport on collection pages.
  // Clip horizontally without trapping sticky descendants or document scrolling.
  const overflowClassName =
    pathname === "/the-memes" || hasProfileShell
      ? "tw-overflow-x-clip"
      : "tw-overflow-y-auto tw-overflow-x-hidden";
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense
  const searchParams = useSearchParams();
  const isSingleDropOpen = searchParams.get("drop") !== null;
  const waveParam = getActiveWaveIdFromUrl({ pathname, searchParams });
  const activeView = getActiveViewFromUrl({
    activeWaveId: waveParam,
    searchParams,
  });
  const { isApp } = useDeviceInfo();
  const phoneRoute = isApp
    ? getPhoneNavigationRoute(
        pathname,
        new URLSearchParams(searchParams.toString()),
        waveParam
      )
    : null;
  const waveNavigationScreen = getWaveNavigationScreen(
    pathname,
    waveParam,
    isApp && searchParams.get("view") === "profile-feed"
  );
  const waveNavigationRef = useWaveNavigationTransition(
    phoneRoute ? null : waveNavigationScreen,
    pathname
  );
  const shouldHideBottomNavForRoute = hidesMobileBottomNavigation({
    pathname,
  });
  const { editingDropId } = useEditingDrop();
  const { isVisible: isKeyboardVisible } = useNativeKeyboard();
  const isEditingOnMobile = isApp && editingDropId !== null;
  const isLayoutKeyboardVisible = isKeyboardVisible && !isViewportLocked;
  const shouldHideBottomNav =
    isLayoutKeyboardVisible || shouldHideBottomNavForRoute;

  const headerWrapperRef = useCallback(
    (node: HTMLDivElement | null) => {
      headerRef.current = node;
      registerRef("header", node);
      setHeaderRef(node);
    },
    [registerRef, setHeaderRef]
  );

  const isNavVisible =
    !isSingleDropOpen && !isEditingOnMobile && !shouldHideBottomNav;
  const shouldRenderBottomNav = !isSingleDropOpen && !isEditingOnMobile;
  const shouldUseContentBottomClearance = contentOwnsBottomNavClearance({
    activeView,
    pathname,
  });
  const routeLoadingHeaderReserve = spaces.measurementsComplete
    ? `${spaces.headerSpace}px`
    : STREAM_ROUTE_LOADING_HEADER_FALLBACK_RESERVE;
  const streamRouteLoadingReserveStyle =
    useMemo<StreamRouteLoadingReserveStyle>(
      () => ({
        [STREAM_ROUTE_LOADING_BOTTOM_RESERVE]:
          isNavVisible && !shouldUseContentBottomClearance
            ? BOTTOM_NAV_RESERVE
            : "0px",
        [STREAM_ROUTE_LOADING_HEADER_RESERVE]: routeLoadingHeaderReserve,
      }),
      [isNavVisible, routeLoadingHeaderReserve, shouldUseContentBottomClearance]
    );
  // The iPhone chat composer already reserves the bottom safe area inside its height.
  const safeAreaClass =
    !isNavVisible && !isLayoutKeyboardVisible
      ? "tw-pb-[env(safe-area-inset-bottom,0px)] has-[[data-ios-chat-composer]]:tw-pb-0"
      : "";
  let activeContent: ReactNode;

  if (activeView === "messages") {
    activeContent = <BrainMobileMessages />;
  } else if (activeView === "waves") {
    activeContent = <WavesQuickVoteView />;
  } else {
    activeContent = <main>{children}</main>;
  }

  const page = (
    <>
      <div
        data-mobile-bottom-nav-scroll-target="true"
        className={`${safeAreaClass} ${overflowClassName}`}
        style={streamRouteLoadingReserveStyle}
      >
        <PullToRefresh contentRef={pullContentRef} triggerZoneRef={headerRef} />
        <div
          ref={pullContentRef}
          {...{ [PULL_TO_REFRESH_TRANSFORM_ROOT_ATTRIBUTE]: "true" }}
        >
          <div data-wave-swipe-page className="tw-group/encrypted-page">
            <div
              ref={headerWrapperRef}
              className="group-has-[[data-encrypted-phone-header]]/encrypted-page:tw-hidden"
            >
              <TouchDeviceHeader />
            </div>
            <div
              ref={waveNavigationRef}
              data-testid="wave-navigation-content"
              data-wave-navigation-screen={waveNavigationScreen ?? undefined}
            >
              {activeContent}
              {isNavVisible && !shouldUseContentBottomClearance && (
                <div className="tw-h-[104px] tw-w-full" />
              )}
            </div>
          </div>
        </div>
      </div>
      {shouldRenderBottomNav && (
        <BottomNavigation
          hidden={shouldHideBottomNav}
          preserveMeasurementWhileHidden={
            isLayoutKeyboardVisible && !shouldHideBottomNavForRoute
          }
        />
      )}
    </>
  );
  return phoneRoute ? (
    <PhoneNavigationStack key={phoneRoute.family} route={phoneRoute}>
      {page}
    </PhoneNavigationStack>
  ) : (
    page
  );
}

export default function AppLayout({ children }: Props) {
  return (
    <Suspense fallback={<AppLayoutFallback>{children}</AppLayoutFallback>}>
      <AppLayoutContent>{children}</AppLayoutContent>
    </Suspense>
  );
}
