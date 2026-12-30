"use client";

import {
  MOBILE_ACTION_ICON_CLASSES,
  MOBILE_ACTION_ITEM_CLASSES,
} from "@/components/compact-menu/constants";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_OPTION_ACTIVE_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import MobileTabsScrollControls from "@/components/brain/my-stream/MobileTabsScrollControls";
import Button from "@/components/utils/button/Button";
import FilterButton from "@/components/utils/button/FilterButton";
import ButtonLink from "@/components/utils/button/ButtonLink";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { ApiWaveScoreSort } from "@/generated/models/ApiWaveScoreSort";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  AdjustmentsHorizontalIcon,
  ArrowsUpDownIcon,
  CalculatorIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  FireIcon,
  ScaleIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import { useId, useRef, useState, type KeyboardEvent } from "react";

export type DiscoverScoreFilter = "ALL" | "SCORE_50" | "HOT_60" | "REP_60";
export type DiscoverSort = ApiWaveScoreSort | "NEWEST" | "LATEST_POSTS";

export const SORT_OPTIONS = [
  { value: ApiWaveScoreSort.Balanced, label: "waves.discovery.sort.balanced" },
  { value: ApiWaveScoreSort.Quality, label: "waves.discovery.sort.quality" },
  { value: ApiWaveScoreSort.Hotness, label: "waves.discovery.sort.hot" },
  { value: ApiWaveScoreSort.Rep, label: "waves.discovery.sort.rep" },
  { value: "NEWEST", label: "waves.discovery.sort.newest" },
  { value: "LATEST_POSTS", label: "waves.discovery.sort.latestPosts" },
] as const;

const FILTER_OPTIONS = [
  { value: "ALL", label: "waves.discovery.filter.all" },
  { value: "SCORE_50", label: "waves.discovery.filter.score" },
  { value: "HOT_60", label: "waves.discovery.filter.hot" },
  { value: "REP_60", label: "waves.discovery.filter.rep" },
] as const;

function onRadioKeyDown<T extends string>(
  event: KeyboardEvent<HTMLButtonElement>,
  options: readonly { readonly value: T }[],
  activeValue: T,
  onChange: (value: T) => void
) {
  const currentIndex = options.findIndex(({ value }) => value === activeValue);
  let nextIndex: number;
  switch (event.key) {
    case "ArrowRight":
    case "ArrowDown":
      nextIndex = (currentIndex + 1) % options.length;
      break;
    case "ArrowLeft":
    case "ArrowUp":
      nextIndex = (currentIndex - 1 + options.length) % options.length;
      break;
    case "Home":
      nextIndex = 0;
      break;
    case "End":
      nextIndex = options.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const nextValue = options[nextIndex]?.value;
  if (!nextValue) return;
  const radioGroup = event.currentTarget.parentElement;
  onChange(nextValue);
  requestAnimationFrame(() => {
    const nextRadio = radioGroup?.querySelector<HTMLElement>(
      `[data-radio-value="${nextValue}"]`
    );
    nextRadio?.focus();
    nextRadio?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

function ScoreSortIcon({
  sort,
  className = "tw-size-4 tw-shrink-0",
}: {
  readonly sort: DiscoverSort;
  readonly className?: string;
}) {
  const icons = {
    [ApiWaveScoreSort.Balanced]: Squares2X2Icon,
    [ApiWaveScoreSort.Quality]: ShieldCheckIcon,
    [ApiWaveScoreSort.Hotness]: FireIcon,
    [ApiWaveScoreSort.Rep]: ScaleIcon,
    NEWEST: CalendarDaysIcon,
    LATEST_POSTS: ClockIcon,
  };
  const Icon = icons[sort];
  return <Icon className={className} aria-hidden="true" />;
}

export function ScoreFormulaLink({
  returnTo,
  desktop = false,
}: {
  readonly returnTo: string;
  readonly desktop?: boolean;
}) {
  const locale = useBrowserLocale();
  const label = t(locale, "waves.discovery.scoreFormula");
  const tooltipId = buildTooltipId("discover-score-formula", useId());
  return (
    <>
      <ButtonLink
        href={{ pathname: "/network/wave-score", query: { returnTo } }}
        variant={desktop ? "ghost" : "secondary"}
        size={null}
        aria-label={label}
        data-tooltip-id={tooltipId}
        data-tooltip-content={label}
        className={
          desktop
            ? "tw-h-9 tw-min-w-9 tw-text-xs desktop-hover:hover:tw-text-iron-100 motion-reduce:tw-transition-none"
            : "tw-size-9 tw-text-xs @[36rem]/discovery-heading:tw-w-auto @[36rem]/discovery-heading:tw-px-3 motion-reduce:tw-transition-none"
        }
      >
        <CalculatorIcon className="tw-size-4 tw-shrink-0" aria-hidden="true" />
        <span
          className={
            desktop
              ? "tw-hidden md:tw-inline"
              : "tw-hidden @[36rem]/discovery-heading:tw-inline"
          }
        >
          {label}
        </span>
      </ButtonLink>
      <BodyPortalTooltip
        id={tooltipId}
        place="bottom"
        offset={8}
        opacity={1}
        style={TOOLTIP_STYLES}
        closeEvents={{ mouseleave: true, blur: true, click: true }}
        globalCloseEvents={{
          escape: true,
          clickOutsideAnchor: true,
          scroll: true,
        }}
      />
    </>
  );
}

export function DiscoverWaveControls({
  phone = false,
  activeFilter,
  activeSort,
  scoreFiltersEnabled,
  onFilterChange,
  onSortChange,
}: {
  readonly phone?: boolean;
  readonly activeFilter: DiscoverScoreFilter;
  readonly activeSort: DiscoverSort;
  readonly scoreFiltersEnabled: boolean;
  readonly onFilterChange: (filter: DiscoverScoreFilter) => void;
  readonly onSortChange: (sort: DiscoverSort) => void;
}) {
  const locale = useBrowserLocale();
  const [sortSheet, setSortSheet] = useState<"unmounted" | "open" | "closed">(
    "unmounted"
  );
  const sortOpen = sortSheet === "open";
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sortLabel = t(locale, "waves.discovery.sort.label");
  const currentLabel = t(
    locale,
    SORT_OPTIONS.find(({ value }) => value === activeSort)?.label ??
      "waves.discovery.sort.balanced"
  );

  const thresholds = (
    <div
      role="radiogroup"
      aria-label={t(locale, "waves.discovery.filter.label")}
      aria-disabled={!scoreFiltersEnabled}
      className={`tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 ${phone ? "tw-flex-wrap" : ""}`}
    >
      {FILTER_OPTIONS.map((option) => {
        const selected = activeFilter === option.value;
        return (
          <FilterButton
            key={option.value}
            selected={selected}
            role="radio"
            aria-checked={selected}
            disabled={!scoreFiltersEnabled}
            tabIndex={scoreFiltersEnabled && selected ? 0 : -1}
            data-radio-value={option.value}
            onClick={() => onFilterChange(option.value)}
            onKeyDown={(event) =>
              onRadioKeyDown(
                event,
                FILTER_OPTIONS,
                activeFilter,
                onFilterChange
              )
            }
            className={
              phone
                ? "tw-min-h-11 tw-grow tw-scroll-mx-1 motion-reduce:tw-transition-none"
                : "tw-scroll-mx-1 motion-reduce:tw-transition-none"
            }
          >
            {t(locale, option.label)}
          </FilterButton>
        );
      })}
    </div>
  );
  const triggerLabel = t(locale, "waves.discovery.sort.open", {
    sort: currentLabel,
  });
  const filterId = useId();
  const filterLabel = FILTER_OPTIONS.find(
    (o) => o.value === activeFilter
  )?.label;
  return (
    <>
      {phone ? (
        <button
          type="button"
          className="tw-flex tw-min-h-11 tw-min-w-11 tw-max-w-full tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-medium tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
          aria-label={triggerLabel}
          aria-describedby={
            activeFilter !== "ALL" && filterLabel ? filterId : undefined
          }
          aria-haspopup="dialog"
          aria-expanded={sortOpen}
          onClick={(event) => {
            // WebKit can leave the previous control focused after a tap.
            event.currentTarget.focus({ preventScroll: true });
            setSortSheet("open");
          }}
        >
          <span className="tw-relative tw-flex tw-min-h-8 tw-min-w-0 tw-items-center tw-gap-1 tw-rounded-full tw-bg-iron-900 tw-px-2 tw-py-1">
            <AdjustmentsHorizontalIcon
              className="tw-size-4 tw-shrink-0"
              aria-hidden="true"
            />
            <span className="tw-hidden tw-truncate @[6.25rem]/discovery-sort:tw-block">
              {currentLabel}
            </span>
            {activeFilter !== "ALL" && filterLabel && (
              <>
                <span
                  aria-hidden="true"
                  className="tw-absolute tw-right-0 tw-top-0 tw-size-2 tw-rounded-full tw-bg-primary-300 @[11rem]/discovery-sort:tw-hidden"
                />
                <span
                  id={filterId}
                  className="tw-sr-only tw-shrink-0 tw-text-primary-300 @[11rem]/discovery-sort:tw-not-sr-only"
                >
                  {t(locale, filterLabel)}
                </span>
              </>
            )}
          </span>
        </button>
      ) : (
        <fieldset className="tw-my-0 -tw-ml-1 tw-mr-0 tw-min-w-0 tw-max-w-full tw-border-0 tw-p-0">
          <legend className="tw-sr-only">
            {t(locale, "waves.discovery.controls")}
          </legend>
          <div className="tw-relative">
            <div
              ref={scrollerRef}
              data-discovery-controls-scroll
              className="tw-no-scrollbar tw-flex tw-scroll-px-12 tw-items-center tw-gap-3 tw-overflow-x-auto tw-p-1"
            >
              <Button
                variant="dropdown"
                size="xs"
                aria-label={triggerLabel}
                aria-haspopup="dialog"
                aria-expanded={sortOpen}
                onClick={() => setSortSheet("open")}
                className="@[70rem]/discovery-controls:tw-hidden motion-reduce:tw-transition-none"
              >
                <ArrowsUpDownIcon className="tw-size-4" aria-hidden="true" />
                {currentLabel}
                <ChevronDownIcon className="tw-size-3" aria-hidden="true" />
              </Button>
              <div className="tw-hidden tw-shrink-0 @[70rem]/discovery-controls:tw-block">
                <CommonTabs<DiscoverSort>
                  variant="connected"
                  connectedSize="sm"
                  items={SORT_OPTIONS.map((option) => ({
                    key: option.value,
                    value: option.value,
                    label: t(locale, option.label),
                    icon: <ScoreSortIcon sort={option.value} />,
                  }))}
                  activeItem={activeSort}
                  filterLabel={sortLabel}
                  setSelected={onSortChange}
                  size="sm"
                  fill={false}
                />
              </div>
              <span
                aria-hidden="true"
                className="tw-h-5 tw-w-px tw-shrink-0 tw-bg-iron-800"
              />
              {thresholds}
            </div>
            <MobileTabsScrollControls
              scrollerRef={scrollerRef}
              fadeColorClassName="tw-from-black tw-via-black/40"
              activeControlSelector={
                '[role="tab"][aria-selected="true"], [role="radio"][aria-checked="true"], button[aria-haspopup="dialog"]'
              }
              scrollLabels={{
                left: t(locale, "user.collected.filters.scrollLeft"),
                right: t(locale, "user.collected.filters.scrollRight"),
              }}
            />
          </div>
        </fieldset>
      )}
      {/* A hidden sheet can restore focus to the dock on iOS. Mount on first
          use and retain it so closing still returns focus to the trigger. */}
      {sortSheet !== "unmounted" && (
        <MobileWrapperDialog
          keepMounted
          isOpen={sortOpen}
          onClose={() => setSortSheet("closed")}
          title={sortLabel}
          titleClassName="tw-text-lg tw-font-semibold"
          focusTitleOnOpen
        >
          <div
            lang={locale}
            className="tw-space-y-1 tw-px-4 tw-pt-4 sm:tw-px-6"
          >
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={activeSort === option.value}
                onClick={() => {
                  onSortChange(option.value);
                  setSortSheet("closed");
                }}
                className={`${MOBILE_ACTION_ITEM_CLASSES} tw-min-h-12 tw-px-3 ${DROPDOWN_OPTION_ACTIVE_CLASSES} focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400`}
              >
                <span
                  className={`${MOBILE_ACTION_ICON_CLASSES} tw-self-center`}
                >
                  <ScoreSortIcon sort={option.value} className="tw-size-5" />
                </span>
                <span
                  className={`tw-min-w-0 tw-flex-1 tw-self-center tw-font-semibold`}
                >
                  {t(locale, option.label)}
                </span>
                {activeSort === option.value && (
                  <CheckIcon
                    className={`tw-size-5 tw-shrink-0 tw-self-center ${DROPDOWN_CHECKMARK_CLASSES}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
          {phone && (
            <div className="tw-px-4 tw-pb-4 tw-pt-3" lang={locale}>
              <p className="tw-mb-2 tw-text-sm tw-font-semibold tw-text-iron-200">
                {t(locale, "waves.discovery.filter.label")}
              </p>
              {thresholds}
            </div>
          )}
        </MobileWrapperDialog>
      )}
    </>
  );
}
