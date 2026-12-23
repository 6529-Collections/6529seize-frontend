"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { CSSProperties, ReactNode } from "react";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { columnPath, niceTicks } from "./numbersModel";
import { figure } from "./numbersText";

/*
 * The room's chart pieces, drawn on the server: column charts in SVG with
 * their words in HTML (so text keeps its size at every width), bars in
 * HTML, and every chart's numbers as a table.
 */

export const PROSE =
  "tw-m-0 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300";

/** A room section: a heading that names it, then its charts. */
export function RoomSection({
  id,
  title,
  children,
}: Readonly<{ id: string; title: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="tw-mt-20 tw-min-w-0 first:tw-mt-0">
      <h2
        id={id}
        className="tw-m-0 tw-mb-4 tw-scroll-mt-24 tw-break-words tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A chart inside a section: its own heading and its one sentence. */
export function ChartBlock({
  id,
  title,
  line,
  children,
}: Readonly<{
  id: string;
  title: string;
  line: ReactNode;
  children: ReactNode;
}>) {
  return (
    <section aria-labelledby={id} className="tw-min-w-0">
      <h3
        id={id}
        className="tw-m-0 tw-mb-2 tw-break-words tw-text-lg tw-font-semibold tw-tracking-tight tw-text-iron-100"
      >
        {title}
      </h3>
      <div className="tw-mb-5">{line}</div>
      {children}
    </section>
  );
}

export interface TableColumn {
  readonly label: string;
  readonly numeric?: boolean;
}

/** A chart's numbers as a table, closed until asked for. */
export function ChartTable({
  name,
  columns,
  rows,
}: Readonly<{
  /** What the table holds, for screen readers. */
  name: string;
  columns: readonly TableColumn[];
  rows: readonly (readonly string[])[];
}>) {
  const locale = useBrowserLocale();

  return (
    <details className="tw-group tw-mt-4">
      <summary
        className={`tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-select-none tw-list-none tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-text-iron-300 hover:tw-text-white [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`}
      >
        <span
          aria-hidden="true"
          className="tw-inline-block tw-text-iron-500 tw-transition-transform group-open:tw-rotate-90 motion-reduce:tw-transition-none"
        >
          ›
        </span>
        <span aria-hidden="true">
          {t(locale, "museum.squiggle.numbers.table.summary")}
        </span>
        <span className="tw-sr-only">
          {t(locale, "museum.squiggle.numbers.table.summaryFor", { name })}
        </span>
      </summary>
      <div className="tw-relative tw-mt-2 tw-max-w-xl tw-overflow-x-auto">
        <table className="tw-w-full tw-border-collapse tw-text-sm">
          <caption className="tw-sr-only">{name}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.label}
                  scope="col"
                  className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-py-2 tw-pr-4 tw-font-medium tw-text-iron-400 last:tw-pr-0 ${
                    column.numeric ? "tw-text-right" : "tw-text-left"
                  }`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row[0]}
                className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900"
              >
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th
                      key={columns[index]?.label ?? index}
                      scope="row"
                      className="tw-py-1.5 tw-pr-4 tw-text-left tw-font-normal tw-text-iron-100"
                    >
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={columns[index]?.label ?? index}
                      className={`tw-py-1.5 tw-pr-4 tw-tabular-nums tw-text-iron-200 last:tw-pr-0 ${
                        columns[index]?.numeric ? "tw-text-right" : ""
                      }`}
                    >
                      {cell}
                    </td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export interface BarItem {
  readonly key: string;
  readonly label: ReactNode;
  /** The number printed at the bar's end. */
  readonly value: string;
  /** The bar's length, 0 to 1 of the track. */
  readonly ratio: number;
  /** A picture before the label. */
  readonly lead?: ReactNode;
}

/**
 * Keep the scale common across rows. When there is no room beside the
 * bar, its value goes below it and the bar uses the whole track.
 */
export function BarList({
  items,
  layout,
}: Readonly<{
  items: readonly BarItem[];
  layout: "stacked" | "inline";
}>) {
  const row =
    layout === "stacked"
      ? "tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-1.5 @[28rem]/bars:tw-grid-cols-[8rem_minmax(0,1fr)] @[28rem]/bars:tw-items-center @[28rem]/bars:tw-gap-4"
      : "tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-1.5 @[14rem]/bars:tw-grid-cols-[5.5rem_minmax(0,1fr)] @[14rem]/bars:tw-items-center @[14rem]/bars:tw-gap-3";
  return (
    <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-3 tw-p-0 tw-@container/bars">
      {items.map((item) => {
        const style: CSSProperties = {
          width:
            item.ratio > 0
              ? `max(2px, ${percent(Math.min(1, item.ratio))})`
              : "0px",
        };
        const bar = (
          <span className={row}>
            <span className="tw-break-words tw-text-sm tw-text-iron-100">
              {item.label}
            </span>
            <span
              className={`tw-grid tw-min-w-0 tw-grid-cols-1 tw-items-center tw-gap-1.5 ${
                layout === "stacked"
                  ? "@[12rem]/bars:tw-grid-cols-[minmax(0,1fr)_7.5rem]"
                  : "@[12rem]/bars:tw-grid-cols-[minmax(0,1fr)_4rem]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`tw-block tw-rounded-r tw-bg-iron-200 ${
                  layout === "stacked" ? "tw-h-3" : "tw-h-2.5"
                }`}
                style={style}
              />
              <span className="tw-text-sm tw-tabular-nums tw-text-iron-300 @[12rem]/bars:tw-text-right">
                {item.value}
              </span>
            </span>
          </span>
        );
        return (
          <li
            key={item.key}
            className={
              item.lead === undefined
                ? "tw-min-w-0"
                : "tw-grid tw-min-w-0 tw-grid-cols-1 tw-items-center tw-gap-x-4 tw-gap-y-2 @[18rem]/bars:tw-grid-cols-[4.5rem_minmax(0,1fr)]"
            }
          >
            {item.lead}
            {bar}
          </li>
        );
      })}
    </ul>
  );
}

export interface Column {
  readonly key: string;
  readonly value: number;
  /** "27 November 2020: 542", shown on hover. */
  readonly title: string;
  /** A CSS colour; the accent grey when absent. */
  readonly fill?: string;
}

// Leave room for a year and the adjacent date, including extra letter spacing.
const TICK_WIDTH = {
  middle: "tw-hidden @[7rem]/axis:tw-inline",
  secondary: "tw-hidden @[17rem]/axis:tw-inline",
  fortnight: "tw-hidden @[24rem]/axis:tw-inline",
};

export interface AxisLabel {
  /** Where it sits, in columns from the left edge (0 to the count). */
  readonly at: number;
  readonly label: string;
  readonly showFrom?: keyof typeof TICK_WIDTH;
  readonly compactLabel?: string;
}

export interface ChartMarker {
  /** In columns from the left edge. */
  readonly at: number;
  readonly label: string;
  /** Draw a line down the plot at `at`. */
  readonly line: boolean;
}

/** Width and height of one column's slot and of the plot, in SVG units. */
const SLOT = 10;
const PLOT = 100;

function percent(value: number): string {
  return `${Number((value * 100).toFixed(4))}%`;
}

/** Left, centred or right on `at`, so labels at the ends stay inside. */
function anchorClass(fraction: number): string {
  if (fraction <= 0.06) return "";
  if (fraction >= 0.94) return "-tw-translate-x-full";
  return "-tw-translate-x-1/2";
}

/**
 * A column chart on a value axis from 0. The SVG draws the columns and
 * stretches to the column width; the numbers and labels around it are HTML.
 */
export function ColumnChart({
  label,
  columns,
  axis,
  markers = [],
}: Readonly<{
  /** What the chart shows, with its main numbers, for screen readers. */
  label: string;
  columns: readonly Column[];
  axis: readonly AxisLabel[];
  markers?: readonly ChartMarker[];
}>) {
  const locale = useBrowserLocale();

  const count = Math.max(1, columns.length);
  const width = count * SLOT;
  const largest = columns.reduce(
    (max, column) => Math.max(max, column.value),
    0
  );
  const { top, ticks } = niceTicks(largest, 3);
  const y = (value: number) => PLOT - (value / top) * PLOT;
  const bar = SLOT * 0.7;
  return (
    <div role="img" aria-label={label} className="tw-min-w-0">
      <div
        aria-hidden="true"
        className="tw-grid tw-grid-cols-[max-content_minmax(0,1fr)] tw-text-xs"
      >
        <div />
        <div className="tw-flex tw-min-h-7 tw-flex-wrap tw-items-end tw-gap-x-2 tw-pb-1.5 tw-@container/markers">
          {markers.map((marker) => {
            const fraction = marker.at / count;
            const alignEnd = fraction > 0.5;
            return (
              <span
                key={marker.label}
                className={`tw-min-w-0 tw-font-medium tw-text-iron-300 ${
                  alignEnd
                    ? "tw-ml-auto tw-text-right @[12rem]/markers:tw-pr-1.5"
                    : ""
                }`}
                style={
                  alignEnd
                    ? { marginRight: percent(1 - fraction) }
                    : { marginLeft: percent(fraction) }
                }
              >
                {marker.label}
              </span>
            );
          })}
        </div>
        <div className="tw-grid tw-items-start tw-justify-items-end tw-pr-1">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="tw-relative tw-col-start-1 tw-row-start-1 -tw-translate-y-1/2 tw-whitespace-nowrap tw-tabular-nums tw-leading-none tw-text-iron-400"
              style={{ top: percent(1 - tick / top) }}
            >
              {figure(tick, locale)}
            </span>
          ))}
        </div>
        <div className="tw-relative tw-h-44 sm:tw-h-56">
          <svg
            viewBox={`0 0 ${width} ${PLOT}`}
            preserveAspectRatio="none"
            className="tw-absolute tw-inset-0 tw-block tw-h-full tw-w-full tw-overflow-visible"
            focusable="false"
          >
            {ticks
              .filter((tick) => tick > 0)
              .map((tick) => (
                <line
                  key={tick}
                  x1={0}
                  x2={width}
                  y1={y(tick)}
                  y2={y(tick)}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  className="tw-stroke-iron-800"
                />
              ))}
            {columns.map((column, index) =>
              column.value > 0 ? (
                <path
                  key={column.key}
                  d={columnPath(
                    {
                      x: index * SLOT + (SLOT - bar) / 2,
                      width: bar,
                      top: y(column.value),
                      bottom: PLOT,
                    },
                    SLOT * 0.2,
                    1.2
                  )}
                  className={
                    column.fill === undefined ? "tw-fill-iron-200" : ""
                  }
                  style={
                    column.fill === undefined
                      ? undefined
                      : { fill: column.fill }
                  }
                />
              ) : null
            )}
            <line
              x1={0}
              x2={width}
              y1={PLOT}
              y2={PLOT}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className="tw-stroke-iron-600"
            />
            {markers
              .filter((marker) => marker.line)
              .map((marker) => (
                <line
                  key={marker.label}
                  x1={marker.at * SLOT}
                  x2={marker.at * SLOT}
                  y1={0}
                  y2={PLOT}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  className="tw-stroke-iron-400"
                />
              ))}
            {columns.map((column, index) => (
              <rect
                key={column.key}
                x={index * SLOT}
                y={0}
                width={SLOT}
                height={PLOT}
                fill="transparent"
              >
                <title>{column.title}</title>
              </rect>
            ))}
          </svg>
        </div>
        <div />
        <div className="tw-relative tw-h-8 tw-@container/axis">
          {axis.map((tick) => {
            const fraction = tick.at / count;
            return (
              <span
                key={`${tick.at}-${tick.label}`}
                className={`tw-absolute tw-top-3 tw-whitespace-nowrap tw-tabular-nums tw-text-iron-400 ${anchorClass(
                  fraction
                )} ${tick.showFrom ? TICK_WIDTH[tick.showFrom] : ""}`}
                style={{ left: percent(fraction) }}
              >
                {tick.compactLabel ? (
                  <>
                    <span className="@[9rem]/axis:tw-hidden">
                      {tick.compactLabel}
                    </span>
                    <span className="tw-hidden @[9rem]/axis:tw-inline">
                      {tick.label}
                    </span>
                  </>
                ) : (
                  tick.label
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
