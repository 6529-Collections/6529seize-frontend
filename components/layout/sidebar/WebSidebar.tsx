"use client";

import { textDirection } from "@/i18n/direction";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { trapTabFocus } from "@/components/utils/modal/focusTrap";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { useSiteSearchRequest } from "@/hooks/useSiteSearchRequest";
import { Tooltip as ReactTooltip } from "react-tooltip";
import { useKey } from "react-use";
import BellIcon from "@/components/common/icons/BellIcon";
import LazyHeaderSearchModal, {
  preloadHeaderSearchModal,
  useHeaderSearchModalEarlyPreload,
} from "@/components/header/header-search/LazyHeaderSearchModal";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import useIsConstrainedNetwork from "@/hooks/useIsConstrainedNetwork";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { useAuth } from "../../auth/Auth";
import { useSeizeConnectContext } from "../../auth/SeizeConnectContext";
import HeaderShare from "../../header/share/HeaderShare";
import WebSidebarNavItem from "./nav/WebSidebarNavItem";
import WebSidebarHeader from "./WebSidebarHeader";
import DeferredLanguageSelector from "@/components/i18n/DeferredLanguageSelector";
import WebSidebarNav from "./WebSidebarNav";
import { useAdaptiveSidebarRows } from "./useAdaptiveSidebarRows";
import WebSidebarUser from "./WebSidebarUser";
import WebSidebarVersionUpdate from "./WebSidebarVersionUpdate";
import DesktopNotifications from "@/components/notifications/inbox/DesktopNotifications";

const WavesWarmup = dynamic(() => import("./WavesWarmup"), { ssr: false });

interface WebSidebarProps {
  readonly isCollapsed: boolean;
  readonly onToggle: () => void;
  readonly isMobile: boolean;
  readonly isNarrow?: boolean | undefined;
  readonly isOffcanvasOpen: boolean;
  readonly onCloseOffcanvas: () => void;
  readonly sidebarWidth: string;
}

function WebSidebar({
  isCollapsed,
  onToggle,
  isMobile,
  isNarrow = false,
  isOffcanvasOpen,
  onCloseOffcanvas,
  sidebarWidth,
}: WebSidebarProps) {
  const locale = useBrowserLocale();
  const navRef = useRef<{ closeSubmenu: () => void }>(null);
  const pathname = usePathname();
  const { address, hasValidWalletAuth } = useSeizeConnectContext();
  const hasHydrated = useHasHydrated();
  const { connectedProfile, activeProfileProxy } = useAuth();
  const { haveUnreadNotifications } = useUnreadNotifications(
    hasValidWalletAuth ? (connectedProfile?.handle ?? null) : null,
    {
      enabled: hasValidWalletAuth,
      profileId: connectedProfile?.id,
    }
  );
  const isTouchScreen = useIsTouchDevice();
  const isConstrainedNetwork = useIsConstrainedNetwork();
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const showDesktopSearch = !isMobile;

  // Warm the search modal from the visitor's first interaction (or when idle),
  // so the first open does not wait on the network. The chunk stays out of
  // first-load JS.
  useHeaderSearchModalEarlyPreload(showDesktopSearch);

  useKey(
    (event) => event.key === "k",
    (event) => {
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }

      event.preventDefault();

      if (showDesktopSearch) {
        setIsSearchOpen(true);
      }
    },
    { event: "keydown" }
  );

  useSiteSearchRequest(() => {
    if (!showDesktopSearch) return false;
    setIsSearchOpen(true);
    return true;
  });

  // Close sidebar on route change when on mobile
  const prevPathnameRef = useRef(pathname);
  const isOverlayActive = isOffcanvasOpen && (isMobile || isNarrow);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      if ((isMobile || isOverlayActive) && isOffcanvasOpen) {
        onCloseOffcanvas();
      }
    }
  }, [pathname, isMobile, isOverlayActive, isOffcanvasOpen, onCloseOffcanvas]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOverlayActive) return;

    const { window: browserWindow } = globalThis as typeof globalThis & {
      window?: Window | undefined;
    };
    if (browserWindow === undefined) {
      return;
    }

    const handleOverlayKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        onCloseOffcanvas();
        return;
      }
      // Portaled dialogs and listboxes manage their own keyboard navigation.
      const panel = scrollContainerRef.current;
      if (
        event.key === "Tab" &&
        event.target instanceof Node &&
        panel?.contains(event.target)
      ) {
        trapTabFocus(event, panel);
      }
    };

    browserWindow.addEventListener("keydown", handleOverlayKey);
    return () => browserWindow.removeEventListener("keydown", handleOverlayKey);
  }, [isOverlayActive, onCloseOffcanvas]);

  // Sidebar is expanded when offcanvas is open (mobile or narrow desktop)
  const shouldShowCollapsed = isMobile && isOffcanvasOpen ? false : isCollapsed;
  const menuOpener = useRef<{
    readonly button: HTMLButtonElement;
    readonly pathname: string | null;
  } | null>(null);

  useLayoutEffect(() => {
    if (isMobile && isOffcanvasOpen) {
      const panel = scrollContainerRef.current;
      const button = document.activeElement;
      if (
        panel &&
        button instanceof HTMLButtonElement &&
        !panel.contains(button)
      ) {
        menuOpener.current = { button, pathname };
        panel.querySelector<HTMLElement>("a[href], button:enabled")?.focus({
          preventScroll: true,
        });
      }
      return;
    }

    // The mobile drawer unmounts on close. Do not steal focus from a new
    // route or from a dialog that the visitor opened through the menu.
    const opener = menuOpener.current;
    menuOpener.current = null;
    if (
      isMobile &&
      opener !== null &&
      opener.pathname === pathname &&
      opener.button.isConnected &&
      document.activeElement === document.body
    ) {
      opener.button.focus({ preventScroll: true });
    }
  }, [isMobile, isOffcanvasOpen, pathname]);

  const hasAdaptiveRows = !isMobile && shouldShowCollapsed;
  const sectionsRef = useAdaptiveSidebarRows(hasAdaptiveRows);
  const desktopGridRows = hasAdaptiveRows
    ? "tw-grid-rows-[minmax(var(--sidebar-row-height,2.875rem),1fr)_auto_auto]"
    : "tw-grid-rows-[minmax(2.875rem,1fr)_8.625rem_auto]";
  const sidebarGridRows = isMobile
    ? "tw-grid-rows-[minmax(2.875rem,1fr)_auto_auto]"
    : desktopGridRows;

  const handleToggle = () => {
    // Close submenu immediately before toggling
    navRef.current?.closeSubmenu();
    onToggle();
  };

  const shouldRenderSidebar = !isMobile || isOffcanvasOpen;
  if (!shouldRenderSidebar) {
    return null;
  }

  return (
    <>
      {isOverlayActive && (
        <button
          type="button"
          className={
            isMobile
              ? "tw-fixed tw-inset-0 tw-z-[70] tw-border-0 tw-bg-gray-600 tw-bg-opacity-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
              : "tw-fixed tw-inset-0 tw-z-30 tw-border-0 tw-bg-gray-600 tw-bg-opacity-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
          }
          onClick={onCloseOffcanvas}
          tabIndex={-1}
          aria-label={t(locale, "navigation.sidebar.closeOverlay")}
        />
      )}
      <div
        className={
          isMobile
            ? "tw-fixed tw-bottom-0 tw-start-0 tw-top-[var(--desktop-top-inset,0px)] tw-z-[80] focus:tw-outline-none"
            : "tw-fixed tw-bottom-0 tw-start-0 tw-top-[var(--desktop-top-inset,0px)] tw-z-40 focus:tw-outline-none"
        }
        style={isMobile ? undefined : { insetInlineStart: "var(--layout-margin, 0px)" }}
      >
        <div
          className="tw-group/sidebar tw-group tw-relative tw-z-50 tw-h-full tw-border-0 tw-border-y-0 tw-border-s-0 tw-border-e tw-border-solid tw-border-iron-800 tw-bg-black tw-transition-[width] tw-duration-300 tw-ease-in-out focus:tw-outline-none motion-reduce:tw-transition-none"
          style={{
            width: sidebarWidth,
            maxWidth: isMobile ? "calc(100vw - 1.5rem)" : undefined,
          }}
          role="group"
          aria-label={t(locale, "navigation.sidebar.primary")}
          data-primary-sidebar="true"
          ref={scrollContainerRef}
        >
          <div
            className="tw-flex tw-h-full tw-min-h-0 tw-flex-col tw-pt-2"
            data-sidebar-content="true"
          >
            <WebSidebarHeader
              isMobile={isMobile}
              collapsed={shouldShowCollapsed}
              onToggle={handleToggle}
            />

            <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overflow-x-hidden">
              <div
                className={`tw-grid tw-h-full ${sidebarGridRows}`}
                ref={sectionsRef}
                data-sidebar-sections="true"
              >
                <div
                  className="tw-no-scrollbar tw-min-h-0 tw-overflow-y-auto tw-overflow-x-hidden tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300"
                  data-sidebar-scroll="true"
                >
                  <WebSidebarNav
                    ref={navRef}
                    isCollapsed={shouldShowCollapsed}
                  />
                  {hasHydrated &&
                    hasValidWalletAuth &&
                    !isMobile &&
                    !isConstrainedNetwork && <WavesWarmup />}
                </div>

                <div
                  className="tw-flex tw-flex-col tw-justify-end"
                  data-sidebar-section="utilities"
                >
                  {showDesktopSearch && (
                    <div
                      className={`tw-h-[var(--sidebar-row-height,2.875rem)] tw-flex-none tw-px-3 ${
                        hasAdaptiveRows ? "empty:tw-hidden" : ""
                      }`}
                      data-sidebar-version-slot="true"
                    >
                      <WebSidebarVersionUpdate
                        collapsed={shouldShowCollapsed}
                      />
                    </div>
                  )}
                  {showDesktopSearch && (
                    <div className="tw-flex-none tw-px-3">
                      <WebSidebarNavItem
                        onClick={(event?: MouseEvent) => {
                          event?.stopPropagation();
                          setIsSearchOpen(true);
                        }}
                        onPointerEnter={preloadHeaderSearchModal}
                        onFocus={preloadHeaderSearchModal}
                        icon={MagnifyingGlassIcon}
                        active={false}
                        collapsed={shouldShowCollapsed}
                        label={t(locale, "common.search")}
                      />
                    </div>
                  )}
                  <HeaderShare isCollapsed={shouldShowCollapsed} />
                </div>

                {/* Notifications grow upward without moving the utility rows. */}
                <div
                  className={`tw-flex tw-flex-col tw-justify-end ${
                    hasAdaptiveRows ? "tw-pt-3" : ""
                  }`}
                  data-sidebar-section="account"
                >
                  {hasHydrated && address && (
                    <div className="tw-px-3">
                      {isMobile ? (
                        <WebSidebarNavItem
                          href="/notifications"
                          icon={BellIcon}
                          active={pathname.startsWith("/notifications")}
                          collapsed={shouldShowCollapsed}
                          label={t(locale, "navigation.account.notifications")}
                          hasIndicator={haveUnreadNotifications}
                        />
                      ) : (
                        <DesktopNotifications
                          key={`${connectedProfile?.id ?? address}:${activeProfileProxy?.id ?? ""}:${hasValidWalletAuth}`}
                          pathname={pathname}
                          collapsed={shouldShowCollapsed}
                          unread={haveUnreadNotifications}
                        />
                      )}
                    </div>
                  )}
                  <div
                    className={
                      shouldShowCollapsed
                        ? "tw-flex tw-h-[var(--sidebar-row-height,2.875rem)] tw-min-h-11 tw-items-center tw-justify-center tw-px-3"
                        : "tw-min-w-0 tw-px-3"
                    }
                  >
                    <DeferredLanguageSelector
                      compact={shouldShowCollapsed}
                      disabled={!hasHydrated}
                    />
                  </div>
                  <WebSidebarUser
                    isCollapsed={shouldShowCollapsed}
                    profile={null}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {isSearchOpen && (
        <LazyHeaderSearchModal
          onClose={() => setIsSearchOpen(false)}
          wave={null}
        />
      )}
      {!isTouchScreen && (
        <ReactTooltip
          id="sidebar-tooltip"
          place={textDirection(locale) === "rtl" ? "left" : "right"}
          offset={16}
          opacity={1}
          style={{
            padding: "4px 8px",
            background: "#37373E",
            color: "white",
            fontSize: "13px",
            fontWeight: 500,
            borderRadius: "6px",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
            zIndex: 9999,
            pointerEvents: "none",
          }}
          border="1px solid #4C4C55"
        />
      )}
    </>
  );
}

export default WebSidebar;
