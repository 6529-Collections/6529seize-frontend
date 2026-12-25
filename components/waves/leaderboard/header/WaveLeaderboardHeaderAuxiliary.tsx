"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import Button from "@/components/utils/button/Button";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import type { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import {
  AdjustmentsHorizontalIcon,
  DocumentTextIcon,
  ListBulletIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import { PlusIcon } from "@heroicons/react/24/solid";
import React from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "react-tooltip";
import type { LeaderboardViewMode } from "../types";
import {
  CONNECTED_TAB_LIST_CLASSES,
  getConnectedTabButtonClasses,
} from "@/components/utils/select/tabs/connectedTabStyles";

type ActionsRemeasureVariant = "none" | "filter-only" | "with-drop";
type LeaderboardSortItem = CommonSelectItem<WaveDropsLeaderboardSort>;

export function getHeaderControlsRowClass({
  flexClass,
  basisClass,
  compactSubmissionControls,
  balanceSubmissionRows,
  enableControlsScroll,
  showAdditionalActionFilter,
}: {
  readonly flexClass: string;
  readonly basisClass: string;
  readonly compactSubmissionControls: boolean;
  readonly balanceSubmissionRows: boolean;
  readonly enableControlsScroll: boolean;
  readonly showAdditionalActionFilter: boolean;
}) {
  if (showAdditionalActionFilter) {
    return "tw-flex tw-min-w-0 tw-flex-1 tw-flex-wrap tw-items-center tw-gap-2";
  }
  return `tw-flex tw-min-w-0 ${flexClass} tw-flex-nowrap tw-items-center max-md:tw-w-full max-md:tw-justify-between ${
    compactSubmissionControls
      ? "tw-gap-2 md:tw-gap-1 md:[&_[role=tab]]:tw-w-[26px]"
      : "tw-gap-2"
  } ${basisClass} ${balanceSubmissionRows ? "md:tw-justify-between" : ""} ${
    enableControlsScroll
      ? "tw-no-scrollbar tw-overflow-x-auto tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-iron-700/60"
      : "tw-overflow-x-hidden"
  }`;
}

export function getHeaderSortMode({
  isLargeScreen,
}: {
  readonly isLargeScreen: boolean;
}): "tabs" | "dropdown" {
  return isLargeScreen ? "tabs" : "dropdown";
}

export function PriceActionsRow({
  isVisible,
  testId,
  showAdditionalActions,
  actionMode,
  wrapActions,
  desktopOnly,
  children,
}: {
  readonly isVisible: boolean;
  readonly testId:
    | "leaderboard-header-actions-row"
    | "leaderboard-price-actions-row";
  readonly showAdditionalActions: boolean;
  readonly actionMode?: "full" | "icon" | undefined;
  readonly wrapActions?: boolean | undefined;
  readonly desktopOnly: boolean;
  readonly children: React.ReactNode;
}) {
  if (!isVisible) return null;
  let wrapStatus: "yes" | "no" | undefined;
  if (wrapActions !== undefined) wrapStatus = wrapActions ? "yes" : "no";
  return (
    <div
      data-testid={testId}
      data-action-mode={actionMode}
      data-wrap={wrapStatus}
      className={`tw-ml-auto tw-flex tw-flex-shrink-0 tw-items-center tw-gap-2 ${
        showAdditionalActions ? "tw-max-w-full tw-flex-wrap" : ""
      } ${wrapActions ? "tw-basis-auto" : ""} ${desktopOnly ? "max-md:tw-hidden" : ""}`}
    >
      {children}
    </div>
  );
}

export function SubmissionActionsRow({
  isVisible,
  refObject,
  balanceRows,
  desktopOnly,
  additionalActions,
  onCreateDrop,
  createLabel,
}: {
  readonly isVisible: boolean;
  readonly refObject: React.RefObject<HTMLDivElement | null>;
  readonly balanceRows: boolean;
  readonly desktopOnly: boolean;
  readonly additionalActions: React.ReactNode;
  readonly onCreateDrop: (() => void) | undefined;
  readonly createLabel: string;
}) {
  if (!isVisible) return null;
  return (
    <div
      data-testid="leaderboard-submission-actions"
      ref={refObject}
      className={`tw-flex tw-max-w-full tw-flex-wrap tw-items-center tw-gap-2 ${
        balanceRows ? "tw-w-full tw-justify-between" : "tw-ml-auto"
      } ${desktopOnly ? "max-md:tw-hidden" : ""}`}
    >
      {additionalActions}
      {onCreateDrop && (
        <Button onClick={onCreateDrop} variant="primary" size="sm">
          <PlusIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />
          <span>{createLabel}</span>
        </Button>
      )}
    </div>
  );
}

export function MobileLeaderboardCreateButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <Button
      onClick={onClick}
      variant="primary"
      size="sm"
      className="tw-min-w-0 tw-max-w-full max-md:tw-text-[13px]"
    >
      <PlusIcon className="tw-size-4 tw-flex-shrink-0" />
      <span className="tw-truncate">{label}</span>
    </Button>
  );
}

export const getLeaderboardViewModes = (
  isMemesWave: boolean
): readonly LeaderboardViewMode[] =>
  isMemesWave ? ["list", "grid"] : ["list", "grid", "grid_content_only"];

export const getActionsRemeasureVariant = ({
  showPriceActions,
  showCreateAction,
}: {
  readonly showPriceActions: boolean;
  readonly showCreateAction: boolean;
}): ActionsRemeasureVariant => {
  if (showPriceActions && showCreateAction) {
    return "with-drop";
  }
  return showPriceActions ? "filter-only" : "none";
};

const getHeaderRowFlexClass = ({
  showPriceActions,
  shouldRenderActionsInPriceRow,
  wrapActions,
}: {
  readonly showPriceActions: boolean;
  readonly shouldRenderActionsInPriceRow: boolean;
  readonly wrapActions: boolean;
}): string => {
  if (!showPriceActions) {
    return "tw-flex-wrap";
  }
  if (shouldRenderActionsInPriceRow) {
    return "tw-flex-nowrap";
  }
  return wrapActions ? "tw-flex-wrap" : "tw-flex-nowrap";
};

export function getHeaderRowLayout({
  showPriceActions,
  isPriceFiltersOpen,
  wrapActions,
  showAdditionalActions,
  useStackedPhoneLayout,
}: {
  readonly showPriceActions: boolean;
  readonly isPriceFiltersOpen: boolean;
  readonly wrapActions: boolean;
  readonly showAdditionalActions: boolean;
  readonly useStackedPhoneLayout: boolean;
}) {
  const shouldRenderActionsInPriceRow =
    showPriceActions && isPriceFiltersOpen && wrapActions;
  const flexClass = showAdditionalActions
    ? "tw-flex-wrap"
    : getHeaderRowFlexClass({
        showPriceActions,
        shouldRenderActionsInPriceRow,
        wrapActions,
      });
  return {
    shouldRenderActionsInPriceRow,
    controlsRowBasisClass:
      wrapActions && !shouldRenderActionsInPriceRow ? "tw-basis-full" : "",
    headerClassName: `tw-flex tw-gap-2 ${flexClass} ${useStackedPhoneLayout ? "tw-items-center max-md:tw-grid max-md:tw-grid-cols-1" : "tw-items-start"}`,
  };
}

const DropModeGlyphIcon: React.FC<{
  readonly className?: string | undefined;
}> = ({ className = "tw-size-4 tw-flex-shrink-0" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="M8.62826 7.89684C8.62826 7.60735 8.62826 6.72633 7.11906 4.34441C6.41025 3.22565 5.71213 2.3144 5.68274 2.27615L5.12514 1.55005L4.56755 2.27615C4.53816 2.3144 3.84008 3.2257 3.13123 4.34441C1.62207 6.72633 1.62207 7.60735 1.62207 7.89684C1.62207 9.82846 3.19352 11.3999 5.12514 11.3999C7.05676 11.3999 8.62826 9.82846 8.62826 7.89684Z"
      fill="currentColor"
    />
    <path
      d="M21.2502 2.24459C20.7301 1.42366 20.2173 0.754227 20.1956 0.726104L19.638 0L19.0805 0.726104C19.0589 0.754227 18.546 1.42366 18.0259 2.24459C17.5419 3.00847 16.8984 4.11804 16.8984 4.931C16.8984 6.44166 18.1274 7.67061 19.638 7.67061C21.1487 7.67061 22.3777 6.44161 22.3777 4.931C22.3777 4.11799 21.7342 3.00847 21.2502 2.24459Z"
      fill="currentColor"
    />
    <path
      d="M13.6806 7.0994L13.1231 6.37329L12.5655 7.0994C12.5083 7.17388 11.1491 8.94805 9.76692 11.1295C7.8616 14.1367 6.89551 16.3717 6.89551 17.7724C6.89551 21.2063 9.68921 24 13.1231 24C16.557 24 19.3506 21.2063 19.3506 17.7724C19.3506 16.3717 18.3845 14.1367 16.4792 11.1295C15.097 8.94805 13.7379 7.17388 13.6806 7.0994Z"
      fill="currentColor"
    />
  </svg>
);

const getViewModeLabel = (
  mode: LeaderboardViewMode,
  locale: MessageLocale
): string => {
  if (mode === "list") {
    return t(locale, "waves.resultsPanel.leaderboard.listView");
  }
  if (mode === "grid") {
    return t(locale, "waves.resultsPanel.leaderboard.gridView");
  }
  return t(locale, "waves.resultsPanel.leaderboard.contentOnly");
};

const getViewModeTabClass = (
  mode: LeaderboardViewMode,
  activeMode: LeaderboardViewMode,
  isMainStage: boolean
): string => {
  return getConnectedTabButtonClasses({
    isActive: activeMode === mode,
    size: isMainStage ? "sm" : "xs",
    presentation: "icon",
  });
};

const getViewModeIcon = (mode: LeaderboardViewMode): React.ReactNode => {
  if (mode === "list") {
    return <ListBulletIcon className="tw-size-5 tw-flex-shrink-0" />;
  }
  if (mode === "grid") {
    return <Squares2X2Icon className="tw-size-5 tw-flex-shrink-0" />;
  }
  return <DocumentTextIcon className="tw-size-5 tw-flex-shrink-0" />;
};

interface HeaderViewModeTabsProps {
  readonly isMainStage?: boolean;
  readonly refObject: React.RefObject<HTMLDivElement | null>;
  readonly viewModes: readonly LeaderboardViewMode[];
  readonly viewMode: LeaderboardViewMode;
  readonly waveId: string;
  readonly onViewModeChange: (mode: LeaderboardViewMode) => void;
}

export const HeaderViewModeTabs: React.FC<HeaderViewModeTabsProps> = ({
  isMainStage = false,
  refObject,
  viewModes,
  viewMode,
  waveId,
  onViewModeChange,
}) => {
  const locale = useBrowserLocale();
  return (
    <div
      ref={refObject}
      role="tablist"
      aria-label={t(locale, "waves.resultsPanel.leaderboard.viewModes")}
      className={`tw-box-border tw-flex ${isMainStage ? "tw-h-[38px]" : "tw-h-9 md:tw-h-[38px]"} tw-flex-shrink-0 tw-items-center tw-whitespace-nowrap ${CONNECTED_TAB_LIST_CLASSES} ${isMainStage ? "" : "tw-backdrop-blur"}`}
    >
      {viewModes.map((mode) => {
        const label = getViewModeLabel(mode, locale);
        return (
          <React.Fragment key={mode}>
            <button
              type="button"
              role="tab"
              aria-label={label}
              aria-selected={viewMode === mode}
              tabIndex={viewMode === mode ? 0 : -1}
              className={getViewModeTabClass(mode, viewMode, isMainStage)}
              onClick={() => onViewModeChange(mode)}
              data-tooltip-id={`leaderboard-view-mode-${mode}-${waveId}`}
            >
              {getViewModeIcon(mode)}
              <span className="tw-sr-only">{label}</span>
            </button>
            {typeof document !== "undefined" &&
              createPortal(
                <Tooltip
                  id={`leaderboard-view-mode-${mode}-${waveId}`}
                  place="top"
                  offset={8}
                  opacity={1}
                  positionStrategy="fixed"
                  style={{
                    padding: "4px 8px",
                    background: "#37373E",
                    color: "white",
                    fontSize: "13px",
                    fontWeight: 500,
                    borderRadius: "6px",
                    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
                    zIndex: 99999,
                    pointerEvents: "none",
                  }}
                >
                  {label}
                </Tooltip>,
                document.body
              )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

interface PriceFilterToggleProps {
  readonly isCompactActions: boolean;
  readonly isPriceFiltersOpen: boolean;
  readonly hasActivePriceFilters: boolean;
  readonly waveId: string;
  readonly onTogglePriceFilters: () => void;
  readonly className?: string | undefined;
  readonly testId?: string | undefined;
}

export const PriceFilterToggle: React.FC<PriceFilterToggleProps> = ({
  isCompactActions,
  isPriceFiltersOpen,
  hasActivePriceFilters,
  waveId,
  onTogglePriceFilters,
  className,
  testId = "leaderboard-price-toggle",
}) => {
  const locale = useBrowserLocale();
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={t(locale, "waves.resultsPanel.leaderboard.toggleFilters")}
      aria-expanded={isPriceFiltersOpen}
      aria-controls={`leaderboard-price-panel-${waveId}`}
      onClick={onTogglePriceFilters}
      className={`tw-inline-flex tw-h-9 tw-items-center tw-rounded-lg tw-border tw-border-solid tw-text-meta tw-font-medium tw-transition ${
        isCompactActions
          ? "tw-w-9 tw-justify-center tw-px-0"
          : "tw-gap-2 tw-px-3.5"
      } ${
        isPriceFiltersOpen || hasActivePriceFilters
          ? "tw-border-white/15 tw-bg-white/10 tw-text-iron-100"
          : "tw-border-white/10 tw-bg-iron-950 tw-text-iron-200 desktop-hover:hover:tw-border-white/15 desktop-hover:hover:tw-bg-white/5"
      } ${className ?? ""}`}
    >
      <AdjustmentsHorizontalIcon className="tw-size-4 tw-flex-shrink-0" />
      {isCompactActions ? (
        <span className="tw-sr-only">
          {t(locale, "waves.resultsPanel.leaderboard.filters")}
        </span>
      ) : (
        <span>{t(locale, "waves.resultsPanel.leaderboard.filters")}</span>
      )}
    </button>
  );
};

interface PriceActionsProps extends PriceFilterToggleProps {
  readonly createLabel: string;
  readonly showCreateAction: boolean;
  readonly onCreateDrop?: (() => void) | undefined;
}

export const PriceActions: React.FC<PriceActionsProps> = ({
  createLabel,
  showCreateAction,
  onCreateDrop,
  ...filterProps
}) => (
  <>
    <PriceFilterToggle {...filterProps} />
    {showCreateAction && (
      <Button
        onClick={() => onCreateDrop?.()}
        variant="primary"
        size="sm"
        className={
          filterProps.isCompactActions ? "tw-w-9 tw-px-0" : "tw-px-3.5"
        }
      >
        {filterProps.isCompactActions ? (
          <>
            <DropModeGlyphIcon />
            <span className="tw-sr-only">{createLabel}</span>
          </>
        ) : (
          <>
            <PlusIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />
            <span>{createLabel}</span>
          </>
        )}
      </Button>
    )}
  </>
);

interface MeasurementProbesProps {
  readonly sortItems: readonly LeaderboardSortItem[];
  readonly activeSortLabel: string;
  readonly showPriceActions: boolean;
  readonly showCreateAction: boolean;
  readonly createLabel: string;
  readonly sortTabsProbeRef: React.RefObject<HTMLDivElement | null>;
  readonly sortDropdownProbeRef: React.RefObject<HTMLDivElement | null>;
  readonly actionsFullProbeRef: React.RefObject<HTMLDivElement | null>;
  readonly actionsIconProbeRef: React.RefObject<HTMLDivElement | null>;
}

export const MeasurementProbes: React.FC<MeasurementProbesProps> = ({
  sortItems,
  activeSortLabel,
  showPriceActions,
  showCreateAction,
  createLabel,
  sortTabsProbeRef,
  sortDropdownProbeRef,
  actionsFullProbeRef,
  actionsIconProbeRef,
}) => {
  const locale = useBrowserLocale();
  return (
    <div
      aria-hidden="true"
      className="tw-pointer-events-none tw-absolute tw-left-0 tw-top-0 tw-h-0 tw-overflow-hidden tw-whitespace-nowrap tw-opacity-0"
    >
      <div
        ref={sortTabsProbeRef}
        className="tw-inline-flex tw-items-center tw-gap-x-1 tw-rounded-lg tw-bg-iron-950 tw-p-1 tw-ring-1 tw-ring-inset tw-ring-iron-700"
      >
        {sortItems.map((item) => (
          <div
            key={item.key}
            className="tw-flex tw-items-center tw-justify-center tw-whitespace-nowrap tw-rounded-lg tw-border-0 tw-px-3 tw-py-2.5 tw-text-meta tw-font-medium"
          >
            {item.label}
          </div>
        ))}
      </div>

      <div
        ref={sortDropdownProbeRef}
        className="tailwind-scope tw-inline-flex tw-whitespace-nowrap tw-rounded-lg tw-py-2.5 tw-pl-2 tw-pr-6 tw-text-meta tw-font-medium tw-ring-1 tw-ring-inset tw-ring-iron-700"
      >
        {activeSortLabel}
      </div>

      {showPriceActions && (
        <>
          <div
            ref={actionsFullProbeRef}
            className="tw-inline-flex tw-items-center tw-gap-2"
          >
            <div className="tw-inline-flex tw-h-9 tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-px-3.5 tw-text-meta tw-font-medium tw-text-iron-200">
              <AdjustmentsHorizontalIcon className="tw-size-4 tw-flex-shrink-0" />
              <span>{t(locale, "waves.resultsPanel.leaderboard.filters")}</span>
            </div>
            {showCreateAction && (
              <div className="tw-inline-flex tw-items-center tw-justify-center tw-gap-x-1.5 tw-whitespace-nowrap tw-rounded-lg tw-border-0 tw-bg-iron-200 tw-px-3.5 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-950 tw-ring-1 tw-ring-inset tw-ring-white">
                <PlusIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />
                <span>{createLabel}</span>
              </div>
            )}
          </div>

          <div
            ref={actionsIconProbeRef}
            className="tw-inline-flex tw-items-center tw-gap-2"
          >
            <div className="tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-text-xs tw-font-semibold tw-text-iron-200">
              <AdjustmentsHorizontalIcon className="tw-size-4 tw-flex-shrink-0" />
            </div>
            {showCreateAction && (
              <div className="tw-inline-flex tw-items-center tw-justify-center tw-gap-x-1.5 tw-whitespace-nowrap tw-rounded-lg tw-border-0 tw-bg-iron-200 tw-px-2.5 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-950 tw-ring-1 tw-ring-inset tw-ring-white">
                <DropModeGlyphIcon />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
