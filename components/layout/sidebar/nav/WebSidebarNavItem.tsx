"use client";

import React from "react";
import Link from "@/components/navigation/IntentLink";
import useDeviceInfo from "../../../../hooks/useDeviceInfo";
import { useHasHydrated } from "@/hooks/useHasHydrated";

type IconComp = React.ComponentType<{ className?: string | undefined }>;

interface SidebarPrimaryItemProps {
  readonly href?: string | undefined;
  // Loads the page behind the link once this one has settled.
  readonly prefetchWhenIdle?: boolean | undefined;
  readonly onClick?: ((e?: React.MouseEvent) => void) | undefined;
  readonly onPointerEnter?:
    | React.PointerEventHandler<HTMLButtonElement>
    | undefined;
  readonly onPointerLeave?:
    | React.PointerEventHandler<HTMLButtonElement>
    | undefined;
  readonly onKeyDown?:
    | React.KeyboardEventHandler<HTMLButtonElement>
    | undefined;
  readonly onFocus?: React.FocusEventHandler<HTMLButtonElement> | undefined;
  readonly icon?: IconComp | undefined;
  readonly iconSizeClass?: string | undefined;
  readonly label: string;
  readonly active?: boolean | undefined;
  readonly ariaCurrent?: React.AriaAttributes["aria-current"] | undefined;
  readonly collapsed?: boolean | undefined;
  readonly ariaExpanded?: boolean | undefined;
  readonly ariaControls?: string | undefined;
  readonly ariaHasPopup?: React.AriaAttributes["aria-haspopup"] | undefined;
  readonly rightSlot?: React.ReactNode | undefined;
  readonly compactIndicator?: React.ReactNode | undefined;
  readonly hasIndicator?: boolean | undefined;
  readonly indicatorLabel?: string | undefined;
  readonly "data-section"?: string | undefined;
}

function WebSidebarNavItem({
  href,
  prefetchWhenIdle,
  onClick,
  onPointerEnter,
  onPointerLeave,
  onKeyDown,
  onFocus,
  icon: Icon,
  iconSizeClass,
  label,
  active,
  ariaCurrent,
  collapsed,
  ariaExpanded,
  ariaControls,
  ariaHasPopup,
  rightSlot,
  compactIndicator,
  hasIndicator,
  indicatorLabel,
  "data-section": dataSection,
}: SidebarPrimaryItemProps) {
  const { hasTouchScreen } = useDeviceInfo();
  const hasHydrated = useHasHydrated();
  // Only primary navigation can grow. The utility rows occupy fixed grid slots.
  const rowHeight = collapsed
    ? "tw-h-[var(--sidebar-row-height,2.875rem)]"
    : "tw-h-[var(--sidebar-row-height,2.875rem)] [nav_&]:tw-h-auto";

  const content = (
    <div
      className={`tw-flex tw-min-h-[var(--sidebar-row-height,2.875rem)] tw-w-full tw-items-center motion-safe:tw-animate-sidebar-control-in ${
        collapsed ? "" : "tw-gap-x-2"
      }`}
    >
      <div className="tw-flex tw-w-10 tw-flex-shrink-0 tw-items-center tw-justify-center">
        {Icon && (
          <div className="tw-relative">
            <Icon
              aria-hidden="true"
              className={`tw-block tw-h-6 tw-w-6 tw-flex-shrink-0 ${
                iconSizeClass ?? ""
              }`}
            />
            {collapsed && compactIndicator}
            {hasIndicator && (
              <div
                aria-hidden="true"
                className="tw-absolute tw-end-0 tw-top-0 tw-h-2 tw-w-2 tw-flex-shrink-0 tw-rounded-full tw-bg-red"
              />
            )}
          </div>
        )}
      </div>
      <span
        className={`tw-block tw-overflow-hidden tw-whitespace-nowrap tw-transition-all tw-duration-300 motion-reduce:tw-transition-none ${
          collapsed
            ? "tw-w-0 tw-opacity-0"
            : "tw-flex-1 tw-opacity-100 [overflow-wrap:anywhere] [nav_&]:tw-whitespace-normal"
        }`}
      >
        {label}
      </span>
      {!collapsed && rightSlot}
    </div>
  );

  let accessibleLabel: string | undefined;
  if (hasIndicator && indicatorLabel) {
    accessibleLabel = `${label}: ${indicatorLabel}`;
  } else if (collapsed) {
    accessibleLabel = label;
  }

  const commonProps = {
    "aria-label": accessibleLabel,
    ...(!hasTouchScreen && {
      "data-tooltip-id": "sidebar-tooltip",
      "data-tooltip-content": label,
      "data-tooltip-hidden": !collapsed || ariaExpanded === true,
    }),
    ...(dataSection ? { "data-section": dataSection } : {}),
  } as const;

  if (href) {
    return (
      <Link
        href={href}
        prefetchWhenIdle={prefetchWhenIdle}
        className={`tw-touch-action-manipulation tw-block ${rowHeight} tw-w-full tw-cursor-pointer tw-rounded-xl tw-border-none tw-px-2 tw-text-base tw-font-medium tw-no-underline tw-transition-colors tw-duration-200 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-iron-500 focus-visible:tw-ring-offset-2 motion-reduce:tw-transition-none ${
          active
            ? "tw-bg-transparent tw-text-white active:tw-text-white desktop-hover:hover:tw-bg-transparent desktop-hover:hover:tw-text-white"
            : "tw-bg-transparent tw-text-iron-400 active:tw-text-white desktop-hover:hover:tw-bg-transparent desktop-hover:hover:tw-text-white"
        }`}
        aria-current={active ? (ariaCurrent ?? "page") : undefined}
        {...commonProps}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      disabled={!hasHydrated}
      onClick={(e) => onClick?.(e)}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      className={`tw-touch-action-manipulation tw-block ${rowHeight} tw-w-full tw-cursor-pointer tw-rounded-xl tw-border-none tw-bg-transparent tw-px-2 tw-text-start tw-text-base tw-font-medium tw-no-underline tw-transition-colors tw-duration-200 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-iron-500 focus-visible:tw-ring-offset-2 motion-reduce:tw-transition-none ${
        active
          ? "tw-bg-transparent tw-text-white active:tw-text-white desktop-hover:hover:tw-bg-transparent desktop-hover:hover:tw-text-white"
          : "tw-bg-transparent tw-text-iron-400 active:tw-text-white desktop-hover:hover:tw-bg-transparent desktop-hover:hover:tw-text-white"
      }`}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-haspopup={ariaHasPopup}
      {...commonProps}
    >
      {content}
    </button>
  );
}

export default React.memo(WebSidebarNavItem);
