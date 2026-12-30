"use client";

import React, { useCallback, useMemo } from "react";
import Link from "@/components/navigation/IntentLink";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import type { SidebarNavItem } from "@/components/navigation/navTypes";
import { isSidebarNavItemActive } from "./sidebarActive";
import { useHasHydrated } from "@/hooks/useHasHydrated";

interface WebSidebarExpandableGroupProps {
  readonly groupKey: string;
  readonly name: string;
  readonly items: ReadonlyArray<SidebarNavItem>;
  readonly pathname: string | null;
  readonly expanded: boolean;
  readonly onToggle: (isExpanded: boolean) => void;
}

function WebSidebarExpandableGroup({
  groupKey,
  name,
  items,
  pathname,
  expanded,
  onToggle,
}: WebSidebarExpandableGroupProps) {
  const hasHydrated = useHasHydrated();
  const hasActiveItem = useMemo(
    () => items.some((item) => isSidebarNavItemActive(item, pathname)),
    [items, pathname]
  );

  // Memoized toggle handler
  const handleToggle = useCallback(() => {
    onToggle(!expanded);
  }, [expanded, onToggle]);

  let stateClassName =
    "tw-bg-transparent tw-text-iron-400 active:tw-text-white desktop-hover:hover:tw-bg-transparent desktop-hover:hover:tw-text-white";
  if (hasActiveItem) {
    stateClassName =
      "tw-bg-iron-900/65 tw-text-iron-100 active:tw-text-white desktop-hover:hover:tw-bg-iron-900/80 desktop-hover:hover:tw-text-white";
  } else if (expanded) {
    stateClassName =
      "tw-bg-iron-900/70 tw-text-white active:tw-text-white desktop-hover:hover:tw-bg-iron-900 desktop-hover:hover:tw-text-white";
  }

  return (
    <div>
      {/* Group header with expand button */}
      <button
        type="button"
        disabled={!hasHydrated}
        onClick={handleToggle}
        className={`tw-touch-action-manipulation tw-ms-[2.75rem] tw-flex tw-min-h-11 tw-w-[calc(100%-2.75rem)] tw-cursor-pointer tw-items-center tw-justify-between tw-rounded-xl tw-border-none tw-py-1 tw-pl-3 tw-pr-3 tw-text-start tw-text-sm tw-font-medium tw-no-underline tw-transition-colors tw-duration-200 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-iron-500 focus-visible:tw-ring-offset-2 desktop-hover:tw-min-h-10 ${stateClassName}`}
        aria-expanded={expanded}
        aria-controls={`group-${groupKey}`}
      >
        <span className="tw-min-w-0 tw-flex-1 tw-break-words">{name}</span>
        <ChevronRightIcon
          className={`tw-ms-3 tw-me-2 tw-h-4 tw-w-4 tw-shrink-0 tw-transition-transform tw-duration-200 motion-reduce:tw-transition-none ${
            expanded ? "tw-rotate-90" : "rtl:-tw-scale-x-100"
          }`}
        />
      </button>

      {/* Group items - Animated container */}
      <div
        inert={!expanded}
        className={`tw-grid tw-transition-[grid-template-rows] tw-duration-300 tw-ease-out motion-reduce:tw-transition-none ${
          expanded ? "tw-grid-rows-[1fr]" : "tw-grid-rows-[0fr]"
        }`}
      >
        <div className="tw-overflow-hidden">
          <div id={`group-${groupKey}`} className="tw-mt-0.5">
            {items.map((item) => (
              <GroupLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default React.memo(WebSidebarExpandableGroup);

function GroupLink({
  item,
  pathname,
}: {
  readonly item: SidebarNavItem;
  readonly pathname: string | null;
}) {
  const active = isSidebarNavItemActive(item, pathname);

  return (
    <Link
      href={item.href}
      className={`tw-touch-action-manipulation tw-ms-[2.75rem] tw-flex tw-min-h-11 tw-w-[calc(100%-2.75rem)] tw-cursor-pointer tw-items-center tw-justify-start tw-rounded-xl tw-border-none tw-py-2 tw-pl-3 tw-pr-3 tw-text-sm tw-font-medium tw-no-underline tw-transition-colors tw-duration-200 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-iron-500 focus-visible:tw-ring-offset-2 desktop-hover:tw-min-h-9 ${
        active
          ? "tw-bg-iron-900 tw-text-white active:tw-text-white desktop-hover:hover:tw-bg-iron-900 desktop-hover:hover:tw-text-white"
          : "tw-bg-transparent tw-text-iron-400 active:tw-text-white desktop-hover:hover:tw-bg-transparent desktop-hover:hover:tw-text-white"
      }`}
      aria-current={active ? "page" : undefined}
    >
      <span className="tw-min-w-0 tw-break-words">{item.name}</span>
    </Link>
  );
}
