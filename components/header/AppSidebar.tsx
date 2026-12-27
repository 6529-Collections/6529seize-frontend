"use client";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import {
  Dialog,
  DialogPanel,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { Fragment, useCallback, useEffect, useMemo, useRef } from "react";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { BuildingLibraryIcon } from "@heroicons/react/24/outline";
import {
  DROP_FORGE_PATH,
  DROP_FORGE_TITLE,
} from "@/components/drop-forge/drop-forge.constants";
import { useDropForgePermissions } from "@/hooks/useDropForgePermissions";
import { useContentModeratorAccess } from "@/hooks/content-moderation/useContentModeratorAccess";
import { useSidebarSections } from "@/hooks/useSidebarSections";
import type { SidebarSection } from "@/components/navigation/navTypes";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useAppWallets } from "../app-wallets/AppWalletsContext";
import ChatBubbleIcon from "../common/icons/ChatBubbleIcon";
import DropForgeIcon from "../common/icons/DropForgeIcon";
import { useMembershipNavigation } from "@/hooks/useMembershipNavigation";
import {
  AI_NAVIGATION,
  isAiNavigationActive,
} from "@/components/navigation/aiNavigation";
import { usePathname } from "next/navigation";
import WatchTowerIcon from "../common/icons/WatchTowerIcon";
import {
  isTransactionsNavigationActive,
  showTransactionsNavigation,
  TRANSACTIONS_NAVIGATION,
} from "@/components/navigation/transactionsNavigation";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import AppSidebarHeader from "./AppSidebarHeader";
import AppSidebarMenuItems from "./AppSidebarMenuItems";
import AppUserConnect from "./AppUserConnect";

type SidebarMenu = Parameters<typeof AppSidebarMenuItems>[0]["menu"];

type SidebarMenuChildren = NonNullable<SidebarMenu[number]["children"]>;

function mapSectionToMenuItem(section: SidebarSection): SidebarMenu[number] {
  const children: SidebarMenuChildren = [
    ...section.items.map((item) => ({
      label: item.name,
      path: item.href,
    })),
    ...(section.subsections?.flatMap(
      (subsection): SidebarMenuChildren => [
        {
          menuId: subsection.key,
          label: subsection.name,
          section: true,
          children: subsection.items.map((item) => ({
            label: item.name,
            path: item.href,
          })),
        },
      ]
    ) ?? []),
  ];

  return {
    menuId: section.key,
    label: section.name,
    icon: section.icon,
    children,
  };
}

export default function AppSidebar({
  open,
  onClose,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const membershipNavigation = useMembershipNavigation();
  const pathname = usePathname();
  const { appWalletsSupported } = useAppWallets();
  const { canAccessLanding: showDropForge } = useDropForgePermissions();
  const moderatorAccess = useContentModeratorAccess();
  const showModeration = moderatorAccess.data?.moderator === true;
  const hasPendingModerationCases =
    (moderatorAccess.data?.needs_review_count ?? 0) > 0;
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const sections = useSidebarSections(appWalletsSupported, hideNftPurchasing);
  const handleClose = useCallback(() => onClose(), [onClose]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pendingSignOut = useRef<(() => void) | null>(null);
  useAndroidBackLayer(open, dialogRef, handleClose);

  const handleSignOut = (signOut: () => void) => {
    // Keep the first request until the drawer releases its backdrop and focus trap.
    pendingSignOut.current ??= signOut;
    handleClose();
  };

  const finishClosing = () => {
    const signOut = pendingSignOut.current;
    pendingSignOut.current = null;
    if (!open) {
      signOut?.();
    }
  };

  const clearPendingSignOut = () => {
    pendingSignOut.current = null;
  };

  const menu = useMemo(() => {
    const sectionMap = new Map(
      sections.map((section) => [section.key, section])
    );
    const dropForgeItem: SidebarMenu[number] = {
      label: DROP_FORGE_TITLE,
      path: DROP_FORGE_PATH,
      icon: DropForgeIcon,
    };

    return [
      sectionMap.get("nfts"),
      {
        label: t(locale, "navigation.primary.museum"),
        path: "/museum/network",
        icon: BuildingLibraryIcon,
      },
      sectionMap.get("waves"),
      {
        label: t(locale, "navigation.primary.dms"),
        path: "/messages",
        icon: ChatBubbleIcon,
      },
      {
        label: membershipNavigation.label,
        path: membershipNavigation.href,
        icon: membershipNavigation.icon,
        pending: membershipNavigation.isPending,
        active:
          pathname === membershipNavigation.href ||
          pathname.startsWith(`${membershipNavigation.href}/`),
      },
      {
        label: t(locale, "navigation.primary.ai"),
        path: AI_NAVIGATION.href,
        icon: AI_NAVIGATION.icon,
        active: isAiNavigationActive(pathname),
      },
      ...(showTransactionsNavigation()
        ? [
            {
              label: t(locale, "navigation.primary.transactions"),
              path: TRANSACTIONS_NAVIGATION.href,
              icon: TRANSACTIONS_NAVIGATION.icon,
              active: isTransactionsNavigationActive(pathname),
            },
          ]
        : []),
      sectionMap.get("about"),
      ...(showDropForge ? [dropForgeItem] : []),
      ...(showModeration
        ? [
            {
              label: t(locale, "contentModeration.moderator.menu"),
              path: "/content-moderation",
              icon: WatchTowerIcon,
              hasIndicator: hasPendingModerationCases,
              indicatorLabel: t(
                locale,
                "contentModeration.moderator.openReportsIndicator"
              ),
            },
          ]
        : []),
    ].flatMap((item): SidebarMenu => {
      if (item === undefined) {
        return [];
      }

      if ("key" in item) {
        return [mapSectionToMenuItem(item)];
      }

      return [item];
    });
  }, [
    hasPendingModerationCases,
    locale,
    membershipNavigation,
    pathname,
    sections,
    showDropForge,
    showModeration,
  ]);

  // Close on right-to-left swipe
  useEffect(() => {
    if (!open) return;
    let startX: number | null = null;

    const onTouchStart = (e: TouchEvent) => {
      startX = e.touches[0]?.clientX ?? null;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (startX === null) return;
      const endX = e.changedTouches[0]?.clientX;
      if (endX !== undefined && startX - endX > 80) {
        handleClose();
      }
      startX = null;
    };

    const touchOptions: AddEventListenerOptions = { passive: true };
    globalThis.addEventListener("touchstart", onTouchStart, touchOptions);
    globalThis.addEventListener("touchend", onTouchEnd, touchOptions);
    return () => {
      globalThis.removeEventListener("touchstart", onTouchStart);
      globalThis.removeEventListener("touchend", onTouchEnd);
    };
  }, [open, handleClose]);

  return (
    <Transition
      appear
      show={open}
      as={Fragment}
      beforeEnter={clearPendingSignOut}
      afterLeave={finishClosing}
    >
      <Dialog
        ref={dialogRef}
        aria-label={t(locale, "navigation.sidebar.primary")}
        as="div"
        className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1010] tw-overflow-hidden"
        onClose={handleClose}
      >
        <TransitionChild
          as={Fragment}
          enter="tw-duration-300 tw-ease-out"
          enterFrom="tw-opacity-0"
          enterTo="tw-opacity-100"
          leave="tw-duration-200 tw-ease-in"
          leaveFrom="tw-opacity-100"
          leaveTo="tw-opacity-0"
        >
          <div className="tw-fixed tw-inset-0 tw-bg-gray-600 tw-bg-opacity-50" />
        </TransitionChild>

        <div className="tw-fixed tw-inset-0 tw-flex">
          <TransitionChild
            as={Fragment}
            enter="tw-transform tw-duration-300 tw-ease-out"
            enterFrom="-tw-translate-x-full"
            enterTo="tw-translate-x-0"
            leave="tw-transform tw-duration-200 tw-ease-in"
            leaveFrom="tw-translate-x-0"
            leaveTo="-tw-translate-x-full"
          >
            <DialogPanel className="tw-pointer-events-auto tw-flex tw-size-full tw-max-w-[22.75rem] tw-flex-col tw-bg-iron-950 tw-pb-[env(safe-area-inset-bottom,0px)] tw-pt-[env(safe-area-inset-top,0px)] tw-shadow-xl">
              <AppSidebarHeader onClose={handleClose} />
              <nav
                aria-label={t(locale, "navigation.primary.ariaLabel")}
                className="tw-flex-1 tw-overflow-y-auto tw-pb-6 tw-pt-2 tw-transition-colors tw-duration-500 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300"
              >
                <div className="tw-flex tw-h-full tw-flex-col">
                  <div className="tw-flex-1 tw-px-2">
                    <AppSidebarMenuItems menu={menu} onNavigate={handleClose} />
                  </div>
                  <div className="tw-mt-auto tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-px-2 tw-pt-6">
                    <LanguageSelector inAppDrawer className="tw-mb-2" />
                    <AppUserConnect
                      onNavigate={handleClose}
                      onSignOut={handleSignOut}
                    />
                  </div>
                </div>
              </nav>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  );
}
