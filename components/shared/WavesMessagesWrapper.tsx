"use client";
import { closeDropInCurrentUrl } from "@/helpers/waves/close-drop.helpers";
import { useWaveInformation } from "@/contexts/WaveInformationContext";
import { useWaveById } from "@/hooks/useWaveById";
import WaveInformationSheet from "@/components/brain/mobile/WaveInformationSheet";

import useCreateModalState from "@/hooks/useCreateModalState";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createBreakpoint } from "react-use";
import {
  getActiveWaveIdFromUrl,
  isEncryptedMessagesPathname,
  isMessageComposePathname,
} from "@/helpers/navigation.helpers";
import type { ApiDrop } from "../../generated/models/ApiDrop";
import { DropSize } from "../../helpers/waves/drop.helpers";
import { useSidebarState } from "../../hooks/useSidebarState";
import { useAuth } from "../auth/Auth";
import BrainDesktopDrop from "../brain/BrainDesktopDrop";
import SingleWaveDropLoading from "@/components/waves/drop/SingleWaveDropLoading";
import WebBrainLeftSidebar from "../brain/left-sidebar/web/WebLeftSidebar";
import { useLayout } from "../brain/my-stream/layout/LayoutContext";
import BrainRightSidebar, {
  SidebarTab,
} from "../brain/right-sidebar/BrainRightSidebar";
import CreateWaveModal from "../waves/create-wave/LazyCreateWaveModal";
import { isCreateWavePathname } from "@/helpers/waves/create-wave-route.helpers";
import { WaveChatScrollProvider } from "@/contexts/wave/WaveChatScrollContext";
import {
  useMyStreamActionsOptional,
  useMyStreamOptional,
} from "@/contexts/wave/MyStreamContext";
import { useClosingDropId } from "@/hooks/useClosingDropId";
import {
  DROP_DETAIL_STALE_TIME_MS,
  fetchDropByIdBatched,
  getDropQueryKey,
} from "@/services/api/drop-api";
import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  type Transition,
  useReducedMotion,
} from "framer-motion";
import {
  BRAIN_RIGHT_SIDEBAR_ENTER_TRANSITION,
  BRAIN_RIGHT_SIDEBAR_EXIT_TRANSITION,
} from "@/components/brain/right-sidebar/BrainRightSidebarTypes";
import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";

const useBreakpoint = createBreakpoint({
  XL: 1400,
  LG: SIDEBAR_MOBILE_BREAKPOINT,
  S: 0,
});

interface WavesMessagesWrapperProps {
  readonly children: ReactNode;
  readonly defaultPath?: string | undefined; // "/waves" or "/messages"
  readonly showLeftSidebar?: boolean | undefined;
}

function getValidDropId(rawDropId: string | null): string | undefined {
  return rawDropId && /^[a-zA-Z0-9-_]+$/.test(rawDropId)
    ? rawDropId
    : undefined;
}

function getChatLayoutTransition(
  prefersReducedMotion: boolean | null,
  isInlineRightOpen: boolean
): Transition {
  if (prefersReducedMotion) return { duration: 0 };
  return isInlineRightOpen
    ? BRAIN_RIGHT_SIDEBAR_ENTER_TRANSITION
    : BRAIN_RIGHT_SIDEBAR_EXIT_TRANSITION;
}

const WavesMessagesWrapper: React.FC<WavesMessagesWrapperProps> = ({
  children,
  defaultPath = "/waves",
  showLeftSidebar = true,
}) => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const breakpoint = useBreakpoint();
  const prefersReducedMotion = useReducedMotion();

  // Access layout context for pre-calculated styles
  const { contentContainerStyle } = useLayout();

  // Get global sidebar state
  const { isRightSidebarOpen, closeRightSidebar, openRightSidebar } =
    useSidebarState();
  const information = useWaveInformation();
  const { connectedProfile } = useAuth();
  const { isWaveModalOpen, close } = useCreateModalState();
  const requestMainWavesList =
    useMyStreamActionsOptional()?.requestMainWavesList;
  const selectedWaveId = useMyStreamOptional()?.activeWave.id;
  const isWavesSurface = defaultPath === "/waves";

  // Waves pages read the main list even when the sidebar is hidden (mobile
  // web wave view), so the layout requests it. Messages pages show DMs only.
  useEffect(() => {
    if (!isWavesSurface) {
      return;
    }

    return requestMainWavesList?.();
  }, [isWavesSurface, requestMainWavesList]);

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(SidebarTab.ABOUT);

  const rawDropId = searchParams.get("drop");
  // Waves pages render the shared wave selection. A wave switch sets it in the
  // same event that writes the history entry and it renders before the next
  // paint, while the router's pathname follows in a later transition. Follow
  // the selection there so the phone layout never keeps the list over a URL
  // that already names the next wave. Messages pages render the routed
  // conversation, so they follow the route.
  const waveId =
    (isWavesSurface && selectedWaveId !== undefined
      ? selectedWaveId
      : getActiveWaveIdFromUrl({ pathname, searchParams })) ?? undefined;
  const informationOpen =
    information?.request?.overlay && information.request.waveId === waveId;
  const informationWave = useWaveById(waveId ?? null, {
    enabled: Boolean(informationOpen),
  });

  useEffect(
    () =>
      information?.registerDesktopHandler((requestedWaveId) => {
        if (requestedWaveId !== waveId) return;
        setSidebarTab(SidebarTab.ABOUT);
        openRightSidebar();
      }),
    [information, waveId, openRightSidebar, setSidebarTab]
  );

  // Validate drop ID format (assuming alphanumeric + hyphens)
  const dropId = getValidDropId(rawDropId);
  const { effectiveDropId, beginClosingDrop } = useClosingDropId(dropId);

  // Check if we're on mobile (below LG breakpoint)
  const isMobile = breakpoint === "S";
  const isLargeDesktop = breakpoint === "XL";

  // Auto-close right sidebar when no wave is selected
  useEffect(() => {
    if (!waveId && isRightSidebarOpen) {
      closeRightSidebar();
    }
  }, [waveId, isRightSidebarOpen, closeRightSidebar]);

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

  const onDropClose = useCallback(() => {
    if (dropId) {
      beginClosingDrop(dropId);
    }
    closeDropInCurrentUrl();
  }, [dropId, beginClosingDrop]);

  const isDropOpen = useMemo(
    () =>
      Boolean(
        effectiveDropId &&
        drop?.id.toLowerCase() === effectiveDropId.toLowerCase()
      ),
    [effectiveDropId, drop?.id]
  );

  // Clear logic for when to show each part
  const hasWave = waveId !== undefined;
  const isProfileFeedView =
    defaultPath === "/waves" &&
    pathname === "/waves" &&
    searchParams.get("view") === "profile-feed";
  // The create route has no waveId but IS the main content; without this it
  // is unreachable on mobile (the wave list renders instead of the form).
  // Trailing slashes are tolerated so a normalization change upstream cannot
  // silently re-break mobile reachability.
  const isCreateRoute =
    isCreateWavePathname(pathname) || isMessageComposePathname(pathname);
  // Encrypted chats (D109) have no wave id but are always the main content.
  const isEncryptedRoute = isEncryptedMessagesPathname(pathname);
  // On narrow web screens the unified Messages list lives in the main pane.
  const canShowMainContent =
    !isMobile ||
    (defaultPath === "/messages" && !showLeftSidebar) ||
    hasWave ||
    isCreateRoute ||
    isProfileFeedView ||
    isEncryptedRoute;
  const shouldShowLeftSidebar =
    showLeftSidebar && (!isMobile || (!hasWave && !canShowMainContent));
  const shouldShowMainContent = canShowMainContent;
  const shouldShowDropOverlay = !!effectiveDropId && shouldShowMainContent;
  const shouldShowRightSidebar = Boolean(
    isRightSidebarOpen && waveId && !effectiveDropId
  );
  const canInlineRight = !isMobile && (isLargeDesktop || breakpoint === "LG");
  const rightVariant = canInlineRight ? "inline" : "overlay";
  const isInlineRightOpen = shouldShowRightSidebar && rightVariant === "inline";
  const chatLayoutTransition = getChatLayoutTransition(
    prefersReducedMotion,
    isInlineRightOpen
  );

  // Handle error state for drop loading
  if (dropError && effectiveDropId) {
    console.error("Failed to load drop:", dropError);
  }

  return (
    <WaveChatScrollProvider>
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-col">
        <div className="tw-relative tw-flex tw-min-h-0 tw-flex-grow">
          <div className="tw-relative tw-mx-auto tw-flex tw-min-h-0 tw-w-full tw-max-w-full tw-flex-grow">
            <LazyMotion features={domAnimation}>
              <div
                className="tw-relative tw-flex tw-min-h-0 tw-w-full tw-overflow-hidden"
                style={contentContainerStyle}
              >
                {shouldShowLeftSidebar && (
                  <WebBrainLeftSidebar
                    isCollapsed={isInlineRightOpen}
                    showProfileFeedShortcut={defaultPath === "/waves"}
                  />
                )}
                {shouldShowMainContent && (
                  <m.div
                    layout={!prefersReducedMotion}
                    layoutDependency={isInlineRightOpen}
                    transition={{ layout: chatLayoutTransition }}
                    className={`tw-flex tw-h-full tw-min-h-0 tw-min-w-0 tw-flex-grow tw-flex-col tw-border-y-0 tw-border-l-0 tw-will-change-transform ${isInlineRightOpen ? "" : "tw-border-r tw-border-solid tw-border-iron-800"}`}
                  >
                    <div
                      className="tw-flex tw-h-full tw-min-h-0 tw-flex-1 tw-flex-col"
                      aria-hidden={shouldShowDropOverlay}
                      inert={shouldShowDropOverlay ? true : undefined}
                    >
                      {children}
                    </div>
                  </m.div>
                )}
                {shouldShowDropOverlay && (
                  <div
                    data-wave-drop-overlay=""
                    className="tw-fixed tw-inset-y-0 tw-left-[var(--left-rail,0px)] tw-right-0 tw-z-[1010] lg:tw-absolute lg:tw-inset-0 lg:tw-z-[1010]"
                  >
                    {isDropOpen && drop ? (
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
                    )}
                  </div>
                )}
                <BrainRightSidebar
                  isOpen={shouldShowRightSidebar}
                  variant={rightVariant}
                  waveId={waveId}
                  activeTab={sidebarTab}
                  setActiveTab={setSidebarTab}
                />
              </div>
            </LazyMotion>
          </div>
        </div>
      </div>
      {isWaveModalOpen && (
        <CreateWaveModal
          isOpen={isWaveModalOpen}
          onClose={close}
          profile={connectedProfile}
        />
      )}
      <AnimatePresence>
        {informationOpen && informationWave.wave?.id === waveId && (
          <WaveInformationSheet
            key={information.request.id}
            wave={informationWave.wave}
            onClose={information.close}
          />
        )}
      </AnimatePresence>
    </WaveChatScrollProvider>
  );
};

export default WavesMessagesWrapper;
