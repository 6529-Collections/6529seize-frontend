"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import IconButton from "@/components/utils/button/IconButton";

import { AuthContext } from "@/components/auth/Auth";
import { AdditionalActionFilter } from "./AdditionalActionFilter";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { resolveWaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import { useWaveSubmissionButtonLabel } from "@/hooks/waves/useWaveMetadata";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useWave } from "@/hooks/useWave";
import type { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import { AnimatePresence, motion } from "framer-motion";
import { XMarkIcon } from "@heroicons/react/24/outline";
import React, {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useDebounce } from "react-use";
import { getWaveDropEligibility } from "../dropEligibility";
import type { LeaderboardViewMode } from "../types";
import {
  getActionsRemeasureVariant,
  getHeaderRowLayout,
  getHeaderControlsRowClass,
  getHeaderSortMode,
  getLeaderboardViewModes,
  HeaderViewModeTabs,
  MeasurementProbes,
  MobileLeaderboardCreateButton,
  PriceActions,
  PriceActionsRow,
  PriceFilterToggle,
  SubmissionActionsRow,
} from "./WaveLeaderboardHeaderAuxiliary";
import { useLeaderboardHeaderControlMeasurements } from "./useLeaderboardHeaderControlMeasurements";
import {
  getWaveLeaderboardSortItems,
  WaveleaderboardSort,
} from "./WaveleaderboardSort";
import {
  resolveSubmissionToolbarLayout,
  resolveWaveLeaderboardHeaderLayout,
} from "./waveLeaderboardHeaderLayout";

interface WaveLeaderboardHeaderProps {
  readonly additionalActionOnly?: boolean | undefined;
  readonly onAdditionalActionChange?: ((checked: boolean) => void) | undefined;
  readonly wave: ApiWave;
  readonly onCreateDrop?: (() => void) | undefined;
  readonly additionalActions?: React.ReactNode | undefined;
  readonly viewMode: LeaderboardViewMode;
  readonly onViewModeChange: (mode: LeaderboardViewMode) => void;
  readonly sort: WaveDropsLeaderboardSort;
  readonly onSortChange: (sort: WaveDropsLeaderboardSort) => void;
  readonly minPrice?: number | undefined;
  readonly maxPrice?: number | undefined;
  readonly onPriceRangeChange?:
    | ((values: {
        readonly minPrice: number | undefined;
        readonly maxPrice: number | undefined;
      }) => void)
    | undefined;
}

interface WaveLeaderboardPriceFiltersProps {
  readonly waveId: string;
  readonly minPrice?: number | undefined;
  readonly maxPrice?: number | undefined;
  readonly onPriceRangeChange?:
    | ((values: {
        readonly minPrice: number | undefined;
        readonly maxPrice: number | undefined;
      }) => void)
    | undefined;
  readonly onFiltersActivated: () => void;
  readonly onFiltersCleared: () => void;
  readonly trailingActions?: React.ReactNode | undefined;
}

const toPriceInputValue = (value?: number): string =>
  typeof value === "number" ? value.toString() : "";

const parsePriceInput = (rawValue: string): number | undefined => {
  if (!rawValue.trim()) {
    return undefined;
  }
  const numericValue = Number.parseFloat(rawValue);
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return undefined;
  }
  return numericValue;
};

const isZeroDraftInput = (rawValue: string): boolean => {
  const trimmedValue = rawValue.trim();
  return trimmedValue === "0" || trimmedValue === "0.";
};

const PRICE_FILTER_LONG_PLACEHOLDER_WIDTH = 576;

const WaveLeaderboardPriceFilters: React.FC<
  WaveLeaderboardPriceFiltersProps
> = ({
  waveId,
  minPrice,
  maxPrice,
  onPriceRangeChange,
  onFiltersActivated,
  onFiltersCleared,
  trailingActions,
}) => {
  const locale = useBrowserLocale();
  const [minPriceInput, setMinPriceInput] = useState(() =>
    toPriceInputValue(minPrice)
  );
  const [maxPriceInput, setMaxPriceInput] = useState(() =>
    toPriceInputValue(maxPrice)
  );
  const hasDraftInputEditsRef = useRef(false);
  const priceFiltersContainerRef = useRef<HTMLDivElement | null>(null);
  const subscribePlaceholderMode = useCallback((onStoreChange: () => void) => {
    const container = priceFiltersContainerRef.current;
    const notify = () => onStoreChange();

    notify();

    if (typeof ResizeObserver !== "undefined" && container) {
      const resizeObserver = new ResizeObserver(() => {
        notify();
      });
      resizeObserver.observe(container);
      return () => resizeObserver.disconnect();
    }

    if (typeof window === "undefined") {
      return () => undefined;
    }

    window.addEventListener("resize", notify);
    return () => window.removeEventListener("resize", notify);
  }, []);
  const getPlaceholderSnapshot = useCallback(() => {
    const container = priceFiltersContainerRef.current;
    if (!container) {
      return false;
    }
    return (
      container.getBoundingClientRect().width >=
      PRICE_FILTER_LONG_PLACEHOLDER_WIDTH
    );
  }, []);
  const useLongPlaceholders = useSyncExternalStore(
    subscribePlaceholderMode,
    getPlaceholderSnapshot,
    () => false
  );

  const commitPriceRange = () => {
    if (!onPriceRangeChange) {
      return;
    }

    const nextMinPrice = parsePriceInput(minPriceInput);
    const nextMaxPrice = parsePriceInput(maxPriceInput);
    const hasSameCommittedRange =
      nextMinPrice === minPrice && nextMaxPrice === maxPrice;

    if (hasSameCommittedRange) {
      return;
    }

    const hasActivePriceFilters =
      typeof nextMinPrice === "number" || typeof nextMaxPrice === "number";

    if (hasActivePriceFilters) {
      onFiltersActivated();
    }

    onPriceRangeChange({
      minPrice: nextMinPrice,
      maxPrice: nextMaxPrice,
    });
  };

  useDebounce(
    () => {
      if (!hasDraftInputEditsRef.current) {
        return;
      }
      if (isZeroDraftInput(minPriceInput) || isZeroDraftInput(maxPriceInput)) {
        return;
      }
      commitPriceRange();
    },
    350,
    [
      minPriceInput,
      maxPriceInput,
      minPrice,
      maxPrice,
      onPriceRangeChange,
      onFiltersActivated,
    ]
  );

  const hasAnyPriceInput =
    minPriceInput.trim().length > 0 || maxPriceInput.trim().length > 0;

  return (
    <div
      ref={priceFiltersContainerRef}
      className="tw-flex tw-flex-nowrap tw-items-center tw-gap-2 tw-overflow-x-auto tw-@container/price"
    >
      <div className="tw-min-w-[6.5rem] tw-flex-1 @[28rem]/price:tw-min-w-[8rem] @[36rem]/price:tw-min-w-[9.5rem]">
        <input
          id={`leaderboard-min-price-${waveId}`}
          data-testid="leaderboard-price-min-input"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          aria-label={t(
            locale,
            "waves.resultsPanel.leaderboard.minimumEthLabel"
          )}
          title={t(locale, "waves.resultsPanel.leaderboard.minimumEthLabel")}
          placeholder={
            useLongPlaceholders
              ? t(locale, "waves.resultsPanel.leaderboard.minimumEthLabel")
              : t(locale, "waves.resultsPanel.leaderboard.minPlaceholder")
          }
          value={minPriceInput}
          onChange={(event) => {
            hasDraftInputEditsRef.current = true;
            setMinPriceInput(event.target.value);
          }}
          onBlur={commitPriceRange}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commitPriceRange();
            }
          }}
          className="tw-form-input tw-block tw-h-9 tw-w-full tw-appearance-none tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-normal tw-text-iron-50 tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-600 focus:tw-bg-transparent focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 [&::-webkit-inner-spin-button]:tw-appearance-none [&::-webkit-outer-spin-button]:tw-appearance-none [appearance:textfield]"
        />
      </div>
      <div className="tw-min-w-[6.5rem] tw-flex-1 @[28rem]/price:tw-min-w-[8rem] @[36rem]/price:tw-min-w-[9.5rem]">
        <input
          id={`leaderboard-max-price-${waveId}`}
          data-testid="leaderboard-price-max-input"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          aria-label={t(
            locale,
            "waves.resultsPanel.leaderboard.maximumEthLabel"
          )}
          title={t(locale, "waves.resultsPanel.leaderboard.maximumEthLabel")}
          placeholder={
            useLongPlaceholders
              ? t(locale, "waves.resultsPanel.leaderboard.maximumEthLabel")
              : t(locale, "waves.resultsPanel.leaderboard.maxPlaceholder")
          }
          value={maxPriceInput}
          onChange={(event) => {
            hasDraftInputEditsRef.current = true;
            setMaxPriceInput(event.target.value);
          }}
          onBlur={commitPriceRange}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commitPriceRange();
            }
          }}
          className="tw-form-input tw-block tw-h-9 tw-w-full tw-appearance-none tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-normal tw-text-iron-50 tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-600 focus:tw-bg-transparent focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 [&::-webkit-inner-spin-button]:tw-appearance-none [&::-webkit-outer-spin-button]:tw-appearance-none [appearance:textfield]"
        />
      </div>
      {hasAnyPriceInput && (
        <IconButton
          type="button"
          data-testid="leaderboard-price-clear"
          aria-label={t(
            locale,
            "waves.resultsPanel.leaderboard.clearFiltersLabel"
          )}
          title={t(locale, "waves.resultsPanel.leaderboard.clearFiltersLabel")}
          onClick={() => {
            setMinPriceInput("");
            setMaxPriceInput("");
            onFiltersCleared();
            onPriceRangeChange?.({
              minPrice: undefined,
              maxPrice: undefined,
            });
          }}
          size={36}
          variant="contrast"
        >
          <XMarkIcon className="tw-h-4 tw-w-4" aria-hidden="true" />
        </IconButton>
      )}
      {trailingActions}
    </div>
  );
};

function useLeaderboardPriceFilterVisibility(
  minPrice: number | undefined,
  maxPrice: number | undefined
) {
  const hasActivePriceFilters =
    typeof minPrice === "number" || typeof maxPrice === "number";
  const [isManualFiltersOpen, setIsManualFiltersOpen] = useState(false);
  const [isActiveFiltersCollapsed, setIsActiveFiltersCollapsed] =
    useState(false);
  const isPriceFiltersOpen = hasActivePriceFilters
    ? !isActiveFiltersCollapsed
    : isManualFiltersOpen;

  const onTogglePriceFilters = () => {
    if (hasActivePriceFilters) {
      setIsActiveFiltersCollapsed((current) => !current);
      return;
    }
    setIsManualFiltersOpen((current) => !current);
  };

  return {
    hasActivePriceFilters,
    isPriceFiltersOpen,
    onTogglePriceFilters,
    onFiltersActivated: () => setIsActiveFiltersCollapsed(false),
    onFiltersCleared: () => {
      setIsManualFiltersOpen(false);
      setIsActiveFiltersCollapsed(false);
    },
  };
}

function getSubmissionStrategy(
  participation: ApiWave["participation"] | undefined
) {
  return participation?.submission_strategy ?? null;
}

export const WaveLeaderboardHeader: React.FC<WaveLeaderboardHeaderProps> = ({
  wave,
  onCreateDrop,
  additionalActions,
  viewMode = "list",
  onViewModeChange,
  sort,
  onSortChange,
  minPrice,
  maxPrice,
  onPriceRangeChange,
  additionalActionOnly = false,
  onAdditionalActionChange,
}) => {
  const locale = useBrowserLocale();
  const isLargeScreen = useMediaQuery("(min-width: 1024px)");
  const { connectedProfile, activeProfileProxy } = useContext(AuthContext);
  const { isMemesWave, isCurationWave, isQuorumWave, participation } =
    useWave(wave);
  const submissionStrategy = getSubmissionStrategy(wave.participation);
  const submissionExperience = useMemo(
    () =>
      resolveWaveSubmissionExperience({
        isMemesWave: Boolean(isMemesWave),
        isCurationWave: Boolean(isCurationWave),
        isQuorumWave: Boolean(isQuorumWave),
        submissionStrategy,
      }),
    [isCurationWave, isMemesWave, isQuorumWave, submissionStrategy]
  );
  const isLoggedIn = Boolean(connectedProfile?.handle);
  const showAdditionalActions =
    Boolean(additionalActions) &&
    Boolean(connectedProfile?.id) &&
    !activeProfileProxy;
  const { canCreateDrop } = getWaveDropEligibility({
    isLoggedIn,
    isProxy: Boolean(activeProfileProxy),
    isCurationWave,
    participation,
  });
  const showPriceControls = Boolean(isCurationWave && onPriceRangeChange);
  const isApproveWave = wave.wave.type === ApiWaveType.Approve;
  const sortItems = useMemo(() => {
    return getWaveLeaderboardSortItems({
      locale,
      isApproveWave,
      isCurationWave,
      timeLockMs: wave.wave.time_lock_ms,
    });
  }, [isApproveWave, isCurationWave, locale, wave.wave.time_lock_ms]);
  const viewModes = getLeaderboardViewModes(isMemesWave);
  const {
    hasActivePriceFilters,
    isPriceFiltersOpen,
    onTogglePriceFilters,
    onFiltersActivated,
    onFiltersCleared,
  } = useLeaderboardPriceFilterVisibility(minPrice, maxPrice);

  const sortLabelByValue = useMemo(
    () => new Map(sortItems.map((item) => [item.value, item.label])),
    [sortItems]
  );
  const activeSortLabel =
    sortLabelByValue.get(sort) ??
    sortItems[0]?.label ??
    t(locale, "waves.resultsPanel.leaderboard.currentVote");

  const showPriceActions = showPriceControls;
  const showCreateAction = Boolean(isLoggedIn && canCreateDrop && onCreateDrop);
  const actionsRemeasureVariant = getActionsRemeasureVariant({
    showPriceActions,
    showCreateAction,
  });
  const showDefaultCreateRow = !showPriceActions && isLoggedIn;
  const createLabel = useWaveSubmissionButtonLabel({
    enabled: showCreateAction || showDefaultCreateRow,
    submissionExperience,
    waveId: wave.id,
  });
  const remeasureKey = `${locale}|${activeSortLabel}|actions:${actionsRemeasureVariant}|create:${createLabel}|personal:${showAdditionalActions}`;

  const {
    headerRowRef,
    controlsRowRef,
    viewModeTabsRef,
    sortTabsProbeRef,
    sortDropdownProbeRef,
    sortControlRef,
    submissionActionsRowRef,
    actionsFullProbeRef,
    actionsIconProbeRef,
    measurements,
  } = useLeaderboardHeaderControlMeasurements({
    measureAgainstHeaderRow: showPriceActions || showAdditionalActions,
    remeasureKey,
  });

  const layout = useMemo(
    () =>
      resolveWaveLeaderboardHeaderLayout({
        rowWidth: measurements.rowWidth,
        viewModesWidth: measurements.viewModesWidth,
        sortTabsWidth: measurements.sortTabsWidth,
        sortDropdownWidth: measurements.sortDropdownWidth,
        hasActions: showPriceActions,
        actionsFullWidth: measurements.actionsFullWidth,
        actionsIconWidth: measurements.actionsIconWidth,
        wrapEarlyThresholdPx: 20,
      }),
    [measurements, showPriceActions]
  );
  const showAdditionalActionFilter = isMemesWave && !!onAdditionalActionChange;
  const sortMode = getHeaderSortMode({
    isLargeScreen,
  });

  const isCompactActions = layout.actionMode === "icon";
  const useStackedPhoneLayout = !showAdditionalActionFilter;
  const {
    headerClassName,
    shouldRenderActionsInPriceRow,
    controlsRowBasisClass,
  } = getHeaderRowLayout({
    showPriceActions,
    isPriceFiltersOpen,
    wrapActions: layout.wrapActions,
    showAdditionalActions,
    useStackedPhoneLayout,
  });
  const {
    balanceSubmissionRows,
    compactSubmissionControls,
    controlsRowFlexClass,
  } = resolveSubmissionToolbarLayout({
    ...measurements,
    showAdditionalActions,
    showPriceActions,
    hasFullControlsBasis: controlsRowBasisClass !== "",
  });
  const showHeaderActions = showPriceActions && !shouldRenderActionsInPriceRow;
  const showMobileCreateAction = showPriceActions
    ? showCreateAction
    : showDefaultCreateRow && canCreateDrop;
  const priceFilterProps = {
    isPriceFiltersOpen,
    hasActivePriceFilters,
    waveId: wave.id,
    onTogglePriceFilters,
  };
  const priceActionControls = (
    <>
      {showAdditionalActions && additionalActions}
      <PriceActions
        {...priceFilterProps}
        createLabel={createLabel}
        isCompactActions={isCompactActions}
        showCreateAction={showCreateAction}
        onCreateDrop={onCreateDrop}
      />
    </>
  );

  return (
    <div className="tw-relative tw-flex tw-flex-col tw-gap-y-4 tw-bg-black tw-@container">
      <div
        ref={headerRowRef}
        data-testid="leaderboard-header-row"
        data-submission-layout={balanceSubmissionRows ? "two-rows" : "inline"}
        className={headerClassName}
      >
        {useStackedPhoneLayout && (
          <div
            data-testid="leaderboard-phone-actions"
            className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2 empty:tw-hidden md:tw-hidden"
          >
            {!isApproveWave && (
              <>
                {showMobileCreateAction && onCreateDrop && (
                  <MobileLeaderboardCreateButton
                    label={createLabel}
                    onClick={onCreateDrop}
                  />
                )}
                {showAdditionalActions && additionalActions}
              </>
            )}
            {showPriceActions && (
              <PriceFilterToggle
                {...priceFilterProps}
                className="tw-ml-auto"
                isCompactActions={false}
                testId="leaderboard-phone-price-toggle"
              />
            )}
          </div>
        )}
        <div
          ref={controlsRowRef}
          data-testid="leaderboard-header-controls-row"
          className={getHeaderControlsRowClass({
            flexClass: controlsRowFlexClass,
            basisClass: controlsRowBasisClass,
            compactSubmissionControls,
            balanceSubmissionRows,
            enableControlsScroll: layout.enableControlsScroll,
            showAdditionalActionFilter,
          })}
        >
          <HeaderViewModeTabs
            isMainStage={showAdditionalActionFilter}
            refObject={viewModeTabsRef}
            viewModes={viewModes}
            viewMode={viewMode}
            waveId={wave.id}
            onViewModeChange={onViewModeChange}
          />
          <div ref={sortControlRef} className="tw-min-w-0">
            <WaveleaderboardSort
              isMainStage={showAdditionalActionFilter}
              sort={sort}
              telemetryScope={wave.id}
              onSortChange={onSortChange}
              mode={sortMode}
              items={sortItems}
            />
          </div>
          {showAdditionalActionFilter && (
            <AdditionalActionFilter
              checked={additionalActionOnly}
              onChange={onAdditionalActionChange}
            />
          )}
        </div>
        <PriceActionsRow
          desktopOnly={useStackedPhoneLayout}
          isVisible={showHeaderActions}
          testId="leaderboard-header-actions-row"
          actionMode={layout.actionMode}
          wrapActions={layout.wrapActions}
          showAdditionalActions={showAdditionalActions}
        >
          {priceActionControls}
        </PriceActionsRow>
        <SubmissionActionsRow
          desktopOnly={useStackedPhoneLayout}
          isVisible={
            showDefaultCreateRow || (!showPriceActions && showAdditionalActions)
          }
          refObject={submissionActionsRowRef}
          balanceRows={balanceSubmissionRows}
          additionalActions={showAdditionalActions ? additionalActions : null}
          onCreateDrop={canCreateDrop ? onCreateDrop : undefined}
          createLabel={createLabel}
        />
      </div>

      {showPriceControls && (
        <AnimatePresence initial={false}>
          {isPriceFiltersOpen && (
            <motion.div
              id={`leaderboard-price-panel-${wave.id}`}
              data-testid="leaderboard-price-panel"
              initial={{ opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="tw-overflow-hidden"
            >
              <WaveLeaderboardPriceFilters
                key={`${minPrice ?? ""}|${maxPrice ?? ""}`}
                waveId={wave.id}
                minPrice={minPrice}
                maxPrice={maxPrice}
                onPriceRangeChange={onPriceRangeChange}
                onFiltersActivated={onFiltersActivated}
                onFiltersCleared={onFiltersCleared}
                trailingActions={
                  <PriceActionsRow
                    desktopOnly={useStackedPhoneLayout}
                    isVisible={shouldRenderActionsInPriceRow}
                    testId="leaderboard-price-actions-row"
                    showAdditionalActions={showAdditionalActions}
                  >
                    {priceActionControls}
                  </PriceActionsRow>
                }
              />
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <MeasurementProbes
        sortItems={sortItems}
        activeSortLabel={activeSortLabel}
        showPriceActions={showPriceActions}
        showCreateAction={showCreateAction}
        createLabel={createLabel}
        sortTabsProbeRef={sortTabsProbeRef}
        sortDropdownProbeRef={sortDropdownProbeRef}
        actionsFullProbeRef={actionsFullProbeRef}
        actionsIconProbeRef={actionsIconProbeRef}
      />
    </div>
  );
};
