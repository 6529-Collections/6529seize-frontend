"use client";

import { selectCountKey } from "@/i18n/count-key";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import { formatDate, formatInteger, formatUtcDate } from "@/i18n/format";
import clsx from "clsx";
import { useId } from "react";
import { Tooltip } from "react-tooltip";
import type {
  UserPageBrainActivityCell,
  UserPageBrainActivityViewModel,
} from "./userPageBrainActivity.helpers";
import {
  CELL_GAP_PX,
  CELL_FRAME_STYLE,
  CELL_SIZE_PX,
  DAY_LABEL_COLUMN_WIDTH_PX,
  DAY_LABEL_TOP_OFFSET_PX,
  DAY_LABELS,
  HEATMAP_CONTENT_CLASS_NAME,
  HEATMAP_GRID_STYLE,
  LOADING_HEATMAP_WEEK_COUNT,
  HEATMAP_VIEWPORT_CLASS_NAME,
  LOADING_MONTH_HEADER_SEGMENTS,
  MONTH_LABEL_ROW_HEIGHT_PX,
  TOOLTIP_STYLE,
  type HeatmapTooltipData,
  getHeatmapColumnLeftPx,
  getHeatmapGridWidthPx,
  getCellFrameClassName,
  getCellNodeClassName,
  getCellTooltipAnchorProps,
  getHeatmapTooltipData,
  getPlacedMonthLabels,
} from "./userPageBrainActivityHeatmap.helpers";
import { useHeatmapViewport } from "./userPageBrainActivityHeatmap.viewport";

const LOADING_GRID_WIDTH_PX = getHeatmapGridWidthPx(LOADING_HEATMAP_WEEK_COUNT);
const LOADING_HEATMAP_CELLS = Array.from(
  { length: LOADING_HEATMAP_WEEK_COUNT * 7 },
  (_, index) => {
    const column = Math.floor(index / 7);
    const row = index % 7;

    return {
      key: `loading-${column}-${row}`,
      isPadding:
        (column === 0 && row < 2) ||
        (column === LOADING_HEATMAP_WEEK_COUNT - 1 && row > 4),
      isAccent: (column + row) % 5 === 0,
    };
  }
);

export function UserPageBrainActivityHeatmapLoading() {
  const locale = useBrowserLocale();
  const { viewportRef } = useHeatmapViewport("loading");

  return (
    <div
      className="tw-flex tw-gap-3 tw-px-4"
      aria-label={t(locale, "profileDisplay.controls.loadingActivityHeatmap")}
    >
      <HeatmapDayLabels />
      <div ref={viewportRef} className={HEATMAP_VIEWPORT_CLASS_NAME}>
        <div className={HEATMAP_CONTENT_CLASS_NAME}>
          <HeatmapLoadingMonthLabels />
          <div
            className="tw-grid tw-animate-pulse tw-grid-flow-col tw-grid-rows-7"
            aria-hidden="true"
            style={HEATMAP_GRID_STYLE}
          >
            {LOADING_HEATMAP_CELLS.map((cell) => (
              <HeatmapLoadingCell
                key={cell.key}
                isPadding={cell.isPadding}
                isAccent={cell.isAccent}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UserPageBrainActivityHeatmap({
  activity,
}: Readonly<{
  activity: UserPageBrainActivityViewModel;
}>) {
  const locale = useBrowserLocale();
  const tooltipId = useId();
  const { viewportRef } = useHeatmapViewport(activity.resetKey);

  return (
    <div className="tw-flex tw-gap-3 tw-px-4">
      <HeatmapDayLabels />
      <div ref={viewportRef} className={HEATMAP_VIEWPORT_CLASS_NAME}>
        <div className={HEATMAP_CONTENT_CLASS_NAME}>
          <HeatmapMonthLabels activity={activity} />
          <div
            className="tw-grid tw-grid-flow-col tw-grid-rows-7"
            role="img"
            aria-label={t(locale, "profileDisplay.activity.heatmap")}
            style={HEATMAP_GRID_STYLE}
          >
            {activity.cells.map((cell) => (
              <HeatmapCell key={cell.key} cell={cell} tooltipId={tooltipId} />
            ))}
          </div>
          <Tooltip
            id={tooltipId}
            place="top"
            offset={8}
            opacity={1}
            style={TOOLTIP_STYLE}
            render={({ activeAnchor }) => {
              const tooltipData = getHeatmapTooltipData(activeAnchor);
              return tooltipData ? (
                <HeatmapTooltipContent {...tooltipData} />
              ) : null;
            }}
          />
        </div>
      </div>
    </div>
  );
}

function HeatmapDayLabels() {
  const locale = useBrowserLocale();
  return (
    <div
      className="tw-hidden tw-shrink-0 tw-text-[11px] tw-font-medium tw-uppercase tw-tracking-widest tw-text-iron-500 sm:tw-grid"
      aria-hidden="true"
      style={{
        marginTop: `${DAY_LABEL_TOP_OFFSET_PX}px`,
        width: `${DAY_LABEL_COLUMN_WIDTH_PX}px`,
        gridTemplateRows: `repeat(7, ${CELL_SIZE_PX}px)`,
        rowGap: `${CELL_GAP_PX}px`,
      }}
    >
      {DAY_LABELS.map((label, index) => (
        <div
          key={`${label || "empty"}-${index}`}
          className="tw-flex tw-items-center tw-justify-end"
        >
          {label
            ? formatUtcDate(locale, new Date(Date.UTC(2023, 0, 1 + index)), {
                weekday: "short",
              })
            : null}
        </div>
      ))}
    </div>
  );
}

function HeatmapLoadingCell({
  isPadding,
  isAccent,
}: Readonly<{
  isPadding: boolean;
  isAccent: boolean;
}>) {
  return (
    <div
      className="tw-flex tw-items-center tw-justify-center"
      style={CELL_FRAME_STYLE}
    >
      {!isPadding && (
        <div
          className={clsx(
            "tw-rounded-[2px]",
            isAccent
              ? "tw-h-[9px] tw-w-[9px] tw-bg-white/[0.09]"
              : "tw-h-[7px] tw-w-[7px] tw-bg-white/[0.05]"
          )}
        />
      )}
    </div>
  );
}

function HeatmapCell({
  cell,
  tooltipId,
}: Readonly<{
  cell: UserPageBrainActivityCell;
  tooltipId: string;
}>) {
  return (
    <div
      {...getCellTooltipAnchorProps(cell, tooltipId)}
      className={clsx("tw-group/cell tw-relative", getCellFrameClassName(cell))}
      style={CELL_FRAME_STYLE}
    >
      {cell.state !== "padding" && (
        <div className={getCellNodeClassName(cell, "grid")} />
      )}
    </div>
  );
}

function HeatmapTooltipContent({
  count,
  isoDate,
  intensity,
}: HeatmapTooltipData) {
  const locale = useBrowserLocale();
  const postCountKey = selectCountKey(locale, count, {
    one: "profileDisplay.activity.singlePost",
    other: "profileDisplay.activity.posts",
  });
  const indicatorCell: UserPageBrainActivityCell = {
    key: "tooltip",
    isoDate,
    count,
    ariaLabel: null,
    state: count > 0 ? "active" : "empty",
    intensity,
  };

  return (
    <div className="tw-flex tw-items-center tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-[#1c2128]/95 tw-px-3.5 tw-py-2 tw-shadow-[0_10px_30px_rgba(0,0,0,0.8)] tw-backdrop-blur-md">
      <span className="tw-flex tw-h-3 tw-w-3 tw-items-center tw-justify-center">
        <span className={getCellNodeClassName(indicatorCell, "tooltip")} />
      </span>
      <span className="tw-text-meta/4 tw-font-medium tw-tabular-nums tw-text-iron-100">
        {count === 0
          ? t(locale, "profileDisplay.activity.noPosts")
          : t(locale, postCountKey, { count: formatInteger(locale, count) })}
      </span>
      <span className="tw-h-3 tw-w-px tw-bg-white/15" />
      <span className="tw-text-meta/4 tw-font-normal tw-tabular-nums tw-text-iron-500">
        {formatDate(locale, isoDate)}
      </span>
    </div>
  );
}

function HeatmapLoadingMonthLabels() {
  return (
    <div
      className="tw-relative tw-mb-1 tw-overflow-hidden"
      aria-hidden="true"
      style={{
        height: `${MONTH_LABEL_ROW_HEIGHT_PX}px`,
        width: `${LOADING_GRID_WIDTH_PX}px`,
      }}
    >
      {LOADING_MONTH_HEADER_SEGMENTS.map((segment) => (
        <span
          key={segment.key}
          className="tw-absolute tw-bottom-0 tw-h-[5px] tw-animate-pulse tw-rounded-full tw-bg-white/[0.08]"
          style={{
            left: `${getHeatmapColumnLeftPx(segment.labelColumn)}px`,
            width: `${segment.widthPx}px`,
          }}
        />
      ))}
    </div>
  );
}

function HeatmapMonthLabels({
  activity,
}: Readonly<{
  activity: UserPageBrainActivityViewModel;
}>) {
  const placedMonthLabels = getPlacedMonthLabels(activity.monthLabels);
  const gridWidthPx = getHeatmapGridWidthPx(activity.weekCount);

  return (
    <div
      className="tw-relative tw-mb-1 tw-overflow-hidden tw-text-[11px] tw-font-medium tw-uppercase tw-tracking-widest tw-text-iron-500"
      aria-hidden="true"
      style={{
        height: `${MONTH_LABEL_ROW_HEIGHT_PX}px`,
        width: `${gridWidthPx}px`,
      }}
    >
      {placedMonthLabels.map((label) => (
        <span
          key={label.key}
          className="tw-absolute tw-bottom-0 tw-whitespace-nowrap tw-leading-none"
          style={{ left: `${label.leftPx}px` }}
        >
          {label.label}
        </span>
      ))}
    </div>
  );
}
