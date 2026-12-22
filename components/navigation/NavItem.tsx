"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import type { MouseEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useTitleActions } from "@/contexts/TitleContext";
import { useUnreadIndicator } from "@/hooks/useUnreadIndicator";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { useAuth } from "../auth/Auth";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import { useNotificationsContext } from "../notifications/NotificationsContext";
import { getActiveWaveIdFromUrl } from "@/helpers/navigation.helpers";
import { getProfileHref, getResolvedNavItemState } from "./navItemState";
import { getActiveViewFromUrl, useViewContext } from "./ViewContext";
import type { NavItem as NavItemData } from "./navTypes";

interface Props {
  readonly item: NavItemData;
  readonly variant?: "floating" | "fixed";
  readonly compact?: boolean | undefined;
  readonly isCurrentWaveDm?: boolean;
  readonly fullPrefetch?: boolean;
}

const POINTER_CLICK_SUPPRESSION_MS = 500;

// Keep the route identifiers stable when the displayed language changes.
const NAV_LABELS: Readonly<Partial<Record<string, MessageKey>>> = {
  Discovery: "titleContext.routes.discovery",
  Waves: "navigation.primary.waves",
  Messages: "quickDm.listTitle",
  DMs: "navigation.primary.dms",
  Home: "navigation.primary.home",
  Network: "titleContext.routes.network",
  Collections: "nextgen.navigation.collections",
  Notifications: "navigation.account.notifications",
  Profile: "headerUserMenu.profile",
};

const getIconSlotClass = ({
  compact,
  variant,
}: {
  readonly compact: boolean;
  readonly variant: "floating" | "fixed";
}) => {
  if (variant === "fixed") {
    return "tw-mt-4 tw-flex tw-h-9 tw-items-center tw-justify-center";
  }

  const compactClassName = compact
    ? "tw-h-8 tw-scale-[0.82] sm:tw-h-9 sm:tw-scale-[0.88]"
    : "tw-h-8 tw-scale-[0.9]";

  return `tw-relative tw-z-10 tw-flex tw-items-center tw-justify-center tw-transition-transform tw-duration-300 tw-ease-[cubic-bezier(0.22,1,0.36,1)] group-active:tw-opacity-50 group-data-[pressed=true]:tw-opacity-50 motion-reduce:tw-transition-none ${compactClassName}`;
};

const FixedActiveNavIndicator = () => (
  <div className="tw-absolute tw-left-0 tw-top-0 tw-h-0.5 tw-w-full tw-rounded-full tw-bg-white" />
);

const getHomeIconSizeClass = ({
  compact,
  variant,
}: {
  readonly compact: boolean;
  readonly variant: "floating" | "fixed";
}) => {
  if (variant === "fixed") {
    return "tw-size-9";
  }

  return compact ? "tw-size-8 sm:tw-size-[2.1rem]" : "tw-size-8";
};

const getInactiveIconTextColorClass = (isHighlighted: boolean) =>
  isHighlighted ? "tw-text-white" : "tw-text-iron-300";

const getHomeIconTextColorClass = ({
  isActive,
  variant,
}: {
  readonly isActive: boolean;
  readonly variant: "floating" | "fixed";
}) => (variant === "floating" && isActive ? "tw-text-black" : "tw-text-white");

const getIconTextColorClass = ({
  isActive,
  isHighlighted,
  item,
  variant,
}: {
  readonly isActive: boolean;
  readonly isHighlighted: boolean;
  readonly item: NavItemData;
  readonly variant: "floating" | "fixed";
}) => {
  if (item.name === "Home") {
    return getHomeIconTextColorClass({ isActive, variant });
  }

  if (variant === "fixed") {
    return isHighlighted ? "tw-text-white" : "tw-text-iron-500";
  }

  return isActive
    ? "tw-text-black"
    : getInactiveIconTextColorClass(isHighlighted);
};

const getDisabledButtonClassName = (variant: "floating" | "fixed") => {
  const layoutClassName =
    variant === "fixed"
      ? "tw-justify-start"
      : "tw-justify-center tw-rounded-full";

  return `tw-pointer-events-none tw-relative tw-flex tw-h-full tw-w-full tw-min-w-0 tw-flex-col tw-items-center tw-border-0 tw-bg-transparent tw-opacity-40 tw-transition-colors ${layoutClassName}`;
};

const NavItemLinkContent = ({
  hasUnreadMessages,
  haveUnreadNotifications,
  icon,
  iconSizeClass,
  isActive,
  item,
  compact,
  variant,
}: {
  readonly hasUnreadMessages: boolean;
  readonly haveUnreadNotifications: boolean;
  readonly icon: string;
  readonly iconSizeClass: string;
  readonly isActive: boolean;
  readonly item: NavItemData;
  readonly compact: boolean;
  readonly variant: "floating" | "fixed";
}) => {
  const IconComponent = item.iconComponent;
  const iconTextColorClass = getIconTextColorClass({
    isActive,
    isHighlighted: isActive,
    item,
    variant,
  });
  const resolvedIconSizeClass =
    item.name === "Home"
      ? getHomeIconSizeClass({ compact, variant })
      : iconSizeClass;

  return (
    <div className={getIconSlotClass({ compact, variant })}>
      {isActive && variant === "fixed" && <FixedActiveNavIndicator />}
      {IconComponent ? (
        <IconComponent
          className={`tw-relative tw-z-10 ${resolvedIconSizeClass} ${iconTextColorClass}`}
        />
      ) : (
        <Image
          src={icon}
          alt=""
          width={24}
          height={24}
          unoptimized
          className={`tw-relative tw-z-10 ${resolvedIconSizeClass}`}
        />
      )}
      {item.name === "Notifications" && haveUnreadNotifications && (
        <div className="tw-absolute -tw-right-1 -tw-top-1 tw-h-2.5 tw-w-2.5 tw-rounded-full tw-bg-red"></div>
      )}
      {item.kind === "view" &&
        item.viewKey === "messages" &&
        hasUnreadMessages && (
          <div className="tw-absolute -tw-right-1 -tw-top-1 tw-h-2.5 tw-w-2.5 tw-rounded-full tw-bg-red"></div>
        )}
    </div>
  );
};

const NavItemContent = ({
  item,
  variant = "floating",
  compact = false,
  isCurrentWaveDm = false,
  fullPrefetch = false,
}: Props) => {
  const [pressed, setPressed] = useState(false);
  const pointerStartRef = useRef<{
    readonly pointerId: number;
    readonly x: number;
    readonly y: number;
    readonly bounds: {
      readonly bottom: number;
      readonly left: number;
      readonly right: number;
      readonly top: number;
    };
  } | null>(null);
  const recoveryClickInProgressRef = useRef(false);
  const suppressPointerClickUntilRef = useRef(0);
  const currentPathname = usePathname();
  const retainedScreen = usePhoneNavigationScreen();
  const pathname = retainedScreen?.pathname ?? currentPathname;
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense
  const currentSearchParams = useSearchParams();
  const searchParams = retainedScreen?.searchParams ?? currentSearchParams;
  const activeWaveId = getActiveWaveIdFromUrl({ pathname, searchParams });
  const activeView = getActiveViewFromUrl({
    activeWaveId,
    searchParams,
  });
  const { getNavHref, recordNavClick } = useViewContext();

  const locale = useBrowserLocale();
  const labelKey = Object.hasOwn(NAV_LABELS, item.name)
    ? NAV_LABELS[item.name]
    : undefined;
  const name = labelKey ? t(locale, labelKey) : item.name;
  const language = labelKey ? getMessageLocale(locale, labelKey) : undefined;
  const { icon } = item;
  const { address, seizeConnect, hasValidWalletAuth } =
    useSeizeConnectContext();

  // Add unread notifications logic
  const { connectedProfile } = useAuth();
  const profileHref = getProfileHref({
    address,
    handle: connectedProfile?.handle,
    normalisedHandle: connectedProfile?.normalised_handle,
  });
  const { setTitle } = useTitleActions();
  const { notifications, haveUnreadNotifications } = useUnreadNotifications(
    item.name === "Notifications" && hasValidWalletAuth
      ? (connectedProfile?.handle ?? null)
      : null,
    {
      enabled: hasValidWalletAuth,
      profileId: connectedProfile?.id,
    }
  );

  // Add unread messages logic
  const { hasUnread: hasUnreadMessages } = useUnreadIndicator({
    type: "messages",
    handle:
      item.kind === "view" && item.viewKey === "messages"
        ? (connectedProfile?.handle ?? null)
        : null,
  });

  const { reconcileProfileDeliveredNotifications } = useNotificationsContext();

  useEffect(() => {
    if (item.name !== "Notifications") return;
    if (hasValidWalletAuth && notifications) {
      void reconcileProfileDeliveredNotifications();
    }
  }, [
    hasValidWalletAuth,
    item.name,
    notifications,
    reconcileProfileDeliveredNotifications,
  ]);

  const isNotificationsRoute =
    item.name === "Notifications" &&
    item.kind === "route" &&
    pathname === item.href &&
    activeView === null;
  const unreadCount = notifications?.unread_count ?? 0;
  useEffect(() => {
    if (!isNotificationsRoute) return;
    setTitle(
      haveUnreadNotifications
        ? t(locale, "interface.notificationsTitleUnread", {
            count: formatInteger(locale, unreadCount),
          })
        : t(locale, "interface.notificationsTitle")
    );
  }, [
    haveUnreadNotifications,
    isNotificationsRoute,
    locale,
    setTitle,
    unreadCount,
  ]);

  if (item.disabled) {
    return (
      <button
        type="button"
        aria-label={name}
        lang={language}
        aria-disabled="true"
        disabled
        className={getDisabledButtonClassName(variant)}
      >
        <div className={getIconSlotClass({ compact, variant })}>
          {item.iconComponent ? (
            <item.iconComponent
              className={`${
                item.iconSizeClass ?? "tw-size-7"
              } tw-text-iron-500`}
            />
          ) : (
            <Image
              src={icon}
              alt=""
              width={24}
              height={24}
              unoptimized
              className={item.iconSizeClass ?? "tw-size-7"}
            />
          )}
        </div>
      </button>
    );
  }

  const iconSizeClass = item.iconSizeClass ?? "tw-size-7";
  const { isActive, resolvedItem } = getResolvedNavItemState({
    activeView,
    isCurrentWaveDm,
    item,
    pathname,
    profileHref,
    searchParams,
  });
  const href = getNavHref(resolvedItem);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (recoveryClickInProgressRef.current) {
      recoveryClickInProgressRef.current = false;
    } else if (
      event.detail > 0 &&
      Date.now() <= suppressPointerClickUntilRef.current
    ) {
      suppressPointerClickUntilRef.current = 0;
      event.preventDefault();
      return;
    } else if (Date.now() > suppressPointerClickUntilRef.current) {
      suppressPointerClickUntilRef.current = 0;
    }

    if (item.kind === "route" && item.name === "Profile" && !address) {
      event.preventDefault();
      seizeConnect();
      return;
    }

    recordNavClick(resolvedItem);
  };

  const linkContent = (
    <NavItemLinkContent
      compact={compact}
      hasUnreadMessages={hasUnreadMessages}
      haveUnreadNotifications={haveUnreadNotifications}
      icon={icon}
      iconSizeClass={iconSizeClass}
      isActive={isActive}
      item={item}
      variant={variant}
    />
  );

  const linkClassName =
    variant === "fixed"
      ? "tw-relative tw-flex tw-h-full tw-w-full tw-min-w-0 tw-flex-col tw-items-center tw-justify-start tw-border-0 tw-bg-transparent tw-transition-colors focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-3px] focus-visible:tw-outline-primary-400"
      : "tw-group tw-relative tw-flex tw-h-full tw-w-full tw-min-w-0 tw-touch-manipulation tw-flex-col tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-transition-colors focus:tw-outline-none focus-visible:!tw-outline focus-visible:!tw-outline-2 focus-visible:tw-outline-offset-[-3px] focus-visible:!tw-outline-primary-400";

  const handlePointerDown = (event: PointerEvent<HTMLAnchorElement>) => {
    if (variant === "floating" && event.isPrimary && event.button === 0) {
      suppressPointerClickUntilRef.current = 0;
      recoveryClickInProgressRef.current = false;
      const bounds = event.currentTarget.getBoundingClientRect();
      pointerStartRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        bounds: {
          bottom: bounds.bottom,
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
        },
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      setPressed(true);
    }
  };
  const handlePointerUp = (event: PointerEvent<HTMLAnchorElement>) => {
    const pointerStart = pointerStartRef.current;
    pointerStartRef.current = null;
    setPressed(false);

    if (pointerStart?.pointerId !== event.pointerId) {
      return;
    }
    const movedByUser = Math.hypot(
      event.clientX - pointerStart.x,
      event.clientY - pointerStart.y
    );
    if (movedByUser > 8) {
      suppressPointerClickUntilRef.current =
        Date.now() + POINTER_CLICK_SUPPRESSION_MS;
      return;
    }

    const link = event.currentTarget;
    const bounds = link.getBoundingClientRect();
    const targetMoved =
      Math.max(
        Math.abs(bounds.bottom - pointerStart.bounds.bottom),
        Math.abs(bounds.left - pointerStart.bounds.left),
        Math.abs(bounds.right - pointerStart.bounds.right),
        Math.abs(bounds.top - pointerStart.bounds.top)
      ) > 0.5;
    if (!targetMoved) return;

    // Complete a stationary tap when the dock moved underneath it. The
    // programmatic click is marked so the browser's pointer-generated
    // follow-up click can be ignored without racing a timer.
    event.preventDefault();
    suppressPointerClickUntilRef.current =
      Date.now() + POINTER_CLICK_SUPPRESSION_MS;
    recoveryClickInProgressRef.current = true;
    try {
      link.click();
    } finally {
      recoveryClickInProgressRef.current = false;
    }
  };
  const handlePointerCancel = () => {
    pointerStartRef.current = null;
    recoveryClickInProgressRef.current = false;
    setPressed(false);
  };
  const clearPressed = () => setPressed(false);
  const clearPointerClickSuppression = () => {
    suppressPointerClickUntilRef.current = 0;
  };

  return (
    <Link
      href={href}
      aria-label={name}
      lang={language}
      aria-current={isActive ? "page" : undefined}
      data-pressed={pressed ? "true" : undefined}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={clearPressed}
      onKeyDown={clearPointerClickSuppression}
      onBlur={clearPressed}
      {...(fullPrefetch ? { prefetch: true } : {})}
      className={linkClassName}
    >
      {linkContent}
    </Link>
  );
};

const NavItem = (props: Props) => <NavItemContent {...props} />;

export default NavItem;
