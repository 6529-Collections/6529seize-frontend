"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import {
  SIDEBAR_HOVER_CLOSE_DELAY_MS,
  SIDEBAR_HOVER_OPEN_DELAY_MS,
} from "@/constants/sidebar";
import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import { useAuth } from "@/components/auth/Auth";
import ChatBubbleIcon from "@/components/common/icons/ChatBubbleIcon";
import DropForgeIcon from "@/components/common/icons/DropForgeIcon";
import { useMembershipNavigation } from "@/hooks/useMembershipNavigation";
import {
  AI_NAVIGATION,
  isAiNavigationActive,
} from "@/components/navigation/aiNavigation";
import WatchTowerIcon from "@/components/common/icons/WatchTowerIcon";
import {
  isTransactionsNavigationActive,
  showTransactionsNavigation,
  TRANSACTIONS_NAVIGATION,
} from "@/components/navigation/transactionsNavigation";
import {
  DROP_FORGE_PATH,
  DROP_FORGE_TITLE,
} from "@/components/drop-forge/drop-forge.constants";
import type { SidebarSection } from "@/components/navigation/navTypes";
import { useDropForgePermissions } from "@/hooks/useDropForgePermissions";
import { useContentModeratorAccess } from "@/hooks/content-moderation/useContentModeratorAccess";
import { useSectionMap, useSidebarSections } from "@/hooks/useSidebarSections";
import { useUnreadIndicator } from "@/hooks/useUnreadIndicator";
import { t } from "@/i18n/messages";
import { usePathname } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import WebSidebarExpandable from "./nav/WebSidebarExpandable";
import WebSidebarNavItem from "./nav/WebSidebarNavItem";
import WebSidebarSubmenu from "./nav/WebSidebarSubmenu";
import { isSidebarNavItemActive } from "./nav/sidebarActive";

interface WebSidebarNavProps {
  readonly isCollapsed: boolean;
  // True for signed-in members on desktop, who are likely to open Waves next.
  readonly warmWaves?: boolean | undefined;
}

type BrowserGlobal = typeof globalThis & {
  readonly window?: Window;
};

function getMenuAnchor(trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const rtl = getComputedStyle(trigger).direction === "rtl";
  const edge = rtl
    ? trigger.ownerDocument.documentElement.clientWidth - rect.left
    : rect.right;
  return { start: edge + 12, top: rect.top, height: rect.height };
}

const getBrowserWindow = (): Window | undefined =>
  (globalThis as BrowserGlobal).window;

const getSafePathname = (pathname: string | null): string => pathname ?? "";

const WebSidebarNav = React.forwardRef<
  { closeSubmenu: () => void },
  WebSidebarNavProps
>(({ isCollapsed = false, warmWaves = false }, ref) => {
  const locale = useBrowserLocale();
  const membershipNavigation = useMembershipNavigation();
  const pathname = usePathname();
  const safePathname = getSafePathname(pathname);
  const { connectedProfile } = useAuth();
  const { appWalletsSupported } = useAppWallets();
  const { canAccessLanding: showDropForge } = useDropForgePermissions();
  const moderatorAccess = useContentModeratorAccess();
  const showModeration = moderatorAccess.data?.moderator === true;
  const hasPendingModerationCases =
    (moderatorAccess.data?.needs_review_count ?? 0) > 0;
  const { hasUnread: hasUnreadMessages } = useUnreadIndicator({
    type: "messages",
    handle: connectedProfile?.handle ?? null,
  });

  const [manualExpandedKeys, setManualExpandedKeys] = useState<string[]>([]);
  const [manualCollapsedKeys, setManualCollapsedKeys] = useState<string[]>([]);
  const [openSubmenuKey, setOpenSubmenuKey] = useState<string | null>(null);
  const [submenuAnchor, setSubmenuAnchor] = useState<{
    start: number;
    top: number;
    height: number;
  } | null>(null);
  const [submenuTrigger, setSubmenuTrigger] = useState<HTMLElement | null>(
    null
  );
  const [submenuFocusRequest, setSubmenuFocusRequest] = useState(0);
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );

  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const sections = useSidebarSections(appWalletsSupported, hideNftPurchasing);
  const sectionMap = useSectionMap(sections);
  const nftsSection = sectionMap.get("nfts");
  const wavesSection = sectionMap.get("waves");
  const museumSection = sectionMap.get("museum");
  const aboutSection = sectionMap.get("about");

  const clearHoverOpenTimer = useCallback(() => {
    if (hoverOpenTimerRef.current !== undefined) {
      clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = undefined;
    }
  }, []);

  const clearHoverCloseTimer = useCallback(() => {
    if (hoverCloseTimerRef.current !== undefined) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = undefined;
    }
  }, []);

  const closeSubmenu = useCallback(() => {
    clearHoverOpenTimer();
    clearHoverCloseTimer();
    setOpenSubmenuKey(null);
    setSubmenuAnchor(null);
    setSubmenuTrigger(null);
    setSubmenuFocusRequest(0);
  }, [clearHoverCloseTimer, clearHoverOpenTimer]);

  const openCollapsedSubmenu = useCallback(
    (sectionKey: string, trigger: HTMLElement, focusFirstItem = false) => {
      clearHoverOpenTimer();
      clearHoverCloseTimer();

      setOpenSubmenuKey(sectionKey);
      setSubmenuAnchor(getMenuAnchor(trigger));
      setSubmenuTrigger(trigger);
      setSubmenuFocusRequest((previous) => (focusFirstItem ? previous + 1 : 0));
    },
    [clearHoverCloseTimer, clearHoverOpenTimer]
  );

  const scheduleSubmenuClose = useCallback(() => {
    clearHoverCloseTimer();
    hoverCloseTimerRef.current = setTimeout(() => {
      hoverCloseTimerRef.current = undefined;
      closeSubmenu();
    }, SIDEBAR_HOVER_CLOSE_DELAY_MS);
  }, [clearHoverCloseTimer, closeSubmenu]);

  useImperativeHandle(ref, () => ({ closeSubmenu }), [closeSubmenu]);

  const activeSectionKey = useMemo(() => {
    if (!pathname) return null;
    for (const section of sections) {
      const inItems = section.items.some((item) =>
        isSidebarNavItemActive(item, pathname)
      );
      const inSubsections =
        section.subsections?.some((sub) =>
          sub.items.some((item) => isSidebarNavItemActive(item, pathname))
        ) ?? false;
      if (inItems || inSubsections) return section.key;
    }
    return null;
  }, [pathname, sections]);

  const expandedKeys = useMemo(() => {
    const keys = new Set(manualExpandedKeys);
    if (activeSectionKey && !manualCollapsedKeys.includes(activeSectionKey)) {
      keys.add(activeSectionKey);
    }
    return Array.from(keys);
  }, [activeSectionKey, manualCollapsedKeys, manualExpandedKeys]);

  const handleSectionToggle = useCallback(
    (sectionKey: string, event?: React.MouseEvent) => {
      event?.stopPropagation();

      if (isCollapsed) {
        const target = event?.currentTarget as HTMLElement | undefined;
        if (openSubmenuKey === sectionKey) {
          closeSubmenu();
        } else if (target) {
          openCollapsedSubmenu(sectionKey, target);
        }

        return;
      }

      const isExpanded = expandedKeys.includes(sectionKey);
      if (isExpanded) {
        setManualExpandedKeys((prev) =>
          prev.filter((key) => key !== sectionKey)
        );
        setManualCollapsedKeys((prev) =>
          prev.includes(sectionKey) ? prev : [...prev, sectionKey]
        );
        return;
      }

      setManualCollapsedKeys((prev) =>
        prev.filter((key) => key !== sectionKey)
      );
      setManualExpandedKeys((prev) =>
        prev.includes(sectionKey) ? prev : [...prev, sectionKey]
      );
    },
    [
      closeSubmenu,
      expandedKeys,
      isCollapsed,
      openCollapsedSubmenu,
      openSubmenuKey,
    ]
  );

  const handleSectionPointerEnter = useCallback(
    (sectionKey: string, event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isCollapsed || event.pointerType !== "mouse") {
        return;
      }

      clearHoverOpenTimer();
      clearHoverCloseTimer();

      if (openSubmenuKey === sectionKey) {
        return;
      }

      const trigger = event.currentTarget;
      hoverOpenTimerRef.current = setTimeout(() => {
        hoverOpenTimerRef.current = undefined;
        openCollapsedSubmenu(sectionKey, trigger);
      }, SIDEBAR_HOVER_OPEN_DELAY_MS);
    },
    [
      clearHoverCloseTimer,
      clearHoverOpenTimer,
      isCollapsed,
      openCollapsedSubmenu,
      openSubmenuKey,
    ]
  );

  const handleSectionPointerLeave = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isCollapsed || event.pointerType !== "mouse") {
        return;
      }

      clearHoverOpenTimer();
      if (openSubmenuKey !== null) {
        scheduleSubmenuClose();
      }
    },
    [clearHoverOpenTimer, isCollapsed, openSubmenuKey, scheduleSubmenuClose]
  );

  const handleSectionKeyDown = useCallback(
    (sectionKey: string, event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (!isCollapsed || !["Enter", " "].includes(event.key)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (openSubmenuKey === sectionKey) {
        setSubmenuFocusRequest((previous) => previous + 1);
        return;
      }

      openCollapsedSubmenu(sectionKey, event.currentTarget, true);
    },
    [isCollapsed, openCollapsedSubmenu, openSubmenuKey]
  );

  useEffect(
    () => () => {
      clearHoverOpenTimer();
      clearHoverCloseTimer();
    },
    [clearHoverCloseTimer, clearHoverOpenTimer]
  );

  useEffect(() => {
    if (isCollapsed && submenuTrigger) {
      const updateAnchor = () => {
        const nextAnchor = getMenuAnchor(submenuTrigger);
        setSubmenuAnchor((previous) =>
          previous?.start === nextAnchor.start &&
          previous.top === nextAnchor.top &&
          previous.height === nextAnchor.height
            ? previous
            : nextAnchor
        );
      };

      const browserWindow = getBrowserWindow();
      if (browserWindow === undefined) {
        return undefined;
      }

      const scrollContainer = submenuTrigger.closest(
        "[data-sidebar-scroll='true']"
      );

      // Row density can change when a control appears while a flyout is open.
      const observer =
        typeof ResizeObserver === "undefined"
          ? undefined
          : new ResizeObserver(updateAnchor);
      // eslint-disable-next-line react-you-might-not-need-an-effect/no-adjust-state-on-prop-change -- Observing the trigger schedules a browser geometry callback.
      observer?.observe(submenuTrigger);

      browserWindow.addEventListener("resize", updateAnchor);
      scrollContainer?.addEventListener("scroll", updateAnchor, {
        passive: true,
      });

      return () => {
        observer?.disconnect();
        browserWindow.removeEventListener("resize", updateAnchor);
        scrollContainer?.removeEventListener("scroll", updateAnchor);
      };
    }

    return undefined;
  }, [isCollapsed, submenuTrigger]);

  const renderCollapsedSubmenu = useCallback(
    (sectionKey: string) => {
      if (isCollapsed && openSubmenuKey === sectionKey && submenuAnchor) {
        const openSection = sections.find(
          (section) => section.key === sectionKey
        );
        if (!openSection) {
          return null;
        }

        return (
          <WebSidebarSubmenu
            key={`sidebar-submenu-${sectionKey}`}
            section={openSection}
            pathname={pathname}
            onClose={closeSubmenu}
            startOffset={submenuAnchor.start}
            anchorTop={submenuAnchor.top}
            anchorHeight={submenuAnchor.height}
            triggerElement={submenuTrigger}
            focusRequest={submenuFocusRequest}
            onPointerEnter={clearHoverCloseTimer}
            onPointerLeave={scheduleSubmenuClose}
          />
        );
      }

      return null;
    },
    [
      isCollapsed,
      openSubmenuKey,
      sections,
      pathname,
      closeSubmenu,
      submenuAnchor,
      submenuTrigger,
      submenuFocusRequest,
      clearHoverCloseTimer,
      scheduleSubmenuClose,
    ]
  );

  const renderExpandableSection = (section: SidebarSection) => (
    <li className={isCollapsed ? "tw-relative" : undefined} key={section.key}>
      <WebSidebarExpandable
        section={section}
        expanded={
          isCollapsed
            ? openSubmenuKey === section.key
            : expandedKeys.includes(section.key)
        }
        onToggle={(event) => handleSectionToggle(section.key, event)}
        onPointerEnter={(event) =>
          handleSectionPointerEnter(section.key, event)
        }
        onPointerLeave={handleSectionPointerLeave}
        onKeyDown={(event) => handleSectionKeyDown(section.key, event)}
        collapsed={isCollapsed}
        pathname={pathname}
        data-section={section.key}
      />
      {renderCollapsedSubmenu(section.key)}
    </li>
  );

  const renderDirectSectionLink = (section: SidebarSection) => {
    const primaryItem = section.items[0];

    if (primaryItem === undefined) {
      return null;
    }

    const isPrimaryItemActive = isSidebarNavItemActive(primaryItem, pathname);
    const hasActiveSectionItem = section.items.some((item) =>
      isSidebarNavItemActive(item, pathname)
    );

    return (
      <li key={section.key}>
        <WebSidebarNavItem
          href={primaryItem.href}
          prefetchWhenIdle={warmWaves && section.key === "waves"}
          icon={section.icon}
          active={hasActiveSectionItem}
          ariaCurrent={isPrimaryItemActive ? "page" : "location"}
          collapsed={isCollapsed}
          label={section.name}
          data-section={section.key}
        />
      </li>
    );
  };

  return (
    <nav
      className={`tw-px-3 ${
        isCollapsed
          ? "tw-pt-4"
          : "tw-mt-4 tw-flex tw-h-full tw-flex-col tw-overflow-y-auto tw-overflow-x-hidden tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300"
      }`}
      aria-label={t(locale, "navigation.sidebar.desktop")}
    >
      <ul className="tw-m-0 tw-list-none tw-p-0">
        {nftsSection && renderExpandableSection(nftsSection)}

        {museumSection && renderDirectSectionLink(museumSection)}

        {wavesSection && renderDirectSectionLink(wavesSection)}

        <li>
          <WebSidebarNavItem
            href="/messages"
            icon={ChatBubbleIcon}
            active={safePathname.startsWith("/messages")}
            collapsed={isCollapsed}
            label={t(locale, "navigation.primary.dms")}
            hasIndicator={hasUnreadMessages}
          />
        </li>

        <li
          className={
            membershipNavigation.isPending
              ? "tw-invisible [@media(scripting:none)]:tw-visible"
              : undefined
          }
        >
          <WebSidebarNavItem
            href={membershipNavigation.href}
            icon={membershipNavigation.icon}
            active={
              safePathname === membershipNavigation.href ||
              safePathname.startsWith(`${membershipNavigation.href}/`)
            }
            collapsed={isCollapsed}
            label={membershipNavigation.label}
          />
        </li>
        <li>
          <WebSidebarNavItem
            href={AI_NAVIGATION.href}
            icon={AI_NAVIGATION.icon}
            active={isAiNavigationActive(safePathname)}
            collapsed={isCollapsed}
            label={t(locale, "navigation.primary.ai")}
          />
        </li>
        {showTransactionsNavigation() && (
          <li>
            <WebSidebarNavItem
              href={TRANSACTIONS_NAVIGATION.href}
              icon={TRANSACTIONS_NAVIGATION.icon}
              active={isTransactionsNavigationActive(safePathname)}
              collapsed={isCollapsed}
              label={t(locale, "navigation.primary.transactions")}
            />
          </li>
        )}

        {aboutSection && renderExpandableSection(aboutSection)}

        {showDropForge && (
          <li>
            <WebSidebarNavItem
              href={DROP_FORGE_PATH}
              icon={DropForgeIcon}
              active={
                safePathname === DROP_FORGE_PATH ||
                safePathname.startsWith(`${DROP_FORGE_PATH}/`)
              }
              collapsed={isCollapsed}
              label={DROP_FORGE_TITLE}
            />
          </li>
        )}

        {showModeration && (
          <li>
            <WebSidebarNavItem
              href="/content-moderation"
              icon={WatchTowerIcon}
              active={
                safePathname === "/content-moderation" ||
                safePathname.startsWith("/content-moderation/")
              }
              collapsed={isCollapsed}
              label={t(locale, "contentModeration.moderator.menu")}
              hasIndicator={hasPendingModerationCases}
              indicatorLabel={t(
                locale,
                "contentModeration.moderator.openReportsIndicator"
              )}
            />
          </li>
        )}
      </ul>
    </nav>
  );
});

WebSidebarNav.displayName = "WebSidebarNav";

export default WebSidebarNav;
