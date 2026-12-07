"use client";

import {
  AdjustmentsHorizontalIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  FOCUS_RING,
  QUIET_BUTTON,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { hueStyle, SQUIGGLE_TYPES } from "@/lib/museum/squiggle/script";
import {
  isSquiggleIndex,
  MUSEUM_TOKEN,
  type SquiggleIndex,
} from "@/lib/museum/squiggle/tokenSet";
import { SQUIGGLE_SPECTRUMS } from "@/lib/museum/squiggle/traits";
import {
  activeFilterCount,
  applyFilters,
  bandMiddleHue,
  buildRows,
  COMMUNITY_TRAIT_NAMES,
  facetCounts,
  matches,
  filtersToQuery,
  HUE_BANDS,
  NO_FILTERS,
  parseFilters,
  SORT_ORDERS,
  toggled,
  type Filters,
  type SortOrder,
  type SquiggleRow,
} from "./explorerModel";
import { SquiggleImage } from "./SquiggleImage";

const locale = DEFAULT_LOCALE;
const GAP = 16;
const MIN_CARD = 168;
const CAPTION = 44;

type Loaded =
  | { readonly state: "pending" }
  | { readonly state: "ready"; readonly index: SquiggleIndex }
  | { readonly state: "failed" };

function useSquiggleIndex(): [Loaded, () => void] {
  const [loaded, setLoaded] = useState<Loaded>({ state: "pending" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(squiggleRoutes.index, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body: unknown = await response.json();
        if (!isSquiggleIndex(body)) throw new Error("malformed");
        setLoaded({ state: "ready", index: body });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ state: "failed" });
      });
    return () => controller.abort();
  }, [attempt]);
  const retry = useCallback(() => {
    setLoaded({ state: "pending" });
    setAttempt((value) => value + 1);
  }, []);
  return [loaded, retry];
}

function Fieldset({
  legend,
  children,
}: Readonly<{ legend: string; children: ReactNode }>) {
  return (
    <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
      <legend className="tw-mb-2 tw-p-0 tw-text-sm tw-font-semibold tw-text-iron-100">
        {legend}
      </legend>
      {children}
    </fieldset>
  );
}

const CHIP = `tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-px-3 tw-text-sm has-[:focus-visible]:tw-ring-2 has-[:focus-visible]:tw-ring-primary-400`;

function chipClass(checked: boolean, disabled: boolean): string {
  if (checked) {
    return `${CHIP} tw-border-iron-100 tw-bg-iron-100 tw-text-black`;
  }
  return `${CHIP} tw-border-iron-700 tw-text-iron-200 ${
    disabled ? "tw-opacity-40" : "hover:tw-border-iron-400"
  }`;
}

/** A toggle chip: a real checkbox, styled. */
function Chip({
  label,
  count,
  checked,
  onChange,
  swatch,
}: Readonly<{
  label: string;
  count: number | null;
  checked: boolean;
  onChange: () => void;
  swatch?: string;
}>) {
  const disabled = !checked && count === 0;
  return (
    <label className={chipClass(checked, disabled)}>
      <input
        type="checkbox"
        className="tw-sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      {swatch === undefined ? null : (
        <span
          aria-hidden="true"
          className="tw-size-4 tw-shrink-0 tw-rounded-full tw-border tw-border-solid tw-border-black/40"
          style={{ background: swatch }}
        />
      )}
      <span>{label}</span>
      {count === null ? null : (
        <span
          className={`tw-tabular-nums ${checked ? "tw-text-iron-700" : "tw-text-iron-500"}`}
        >
          {formatInteger(locale, count)}
        </span>
      )}
    </label>
  );
}

/** A choice of one value or none, as radio chips. */
function OneOf<T extends string>({
  name,
  value,
  options,
  onChange,
}: Readonly<{
  name: string;
  value: T | null;
  options: ReadonlyArray<{ value: T; label: string; count: number }>;
  onChange: (value: T | null) => void;
}>) {
  return (
    <div className="tw-flex tw-flex-wrap tw-gap-2">
      <label className={chipClass(value === null, false)}>
        <input
          type="radio"
          name={name}
          className="tw-sr-only"
          checked={value === null}
          onChange={() => onChange(null)}
        />
        {t(locale, "museum.squiggle.explorer.either")}
      </label>
      {options.map((option) => (
        <label
          key={option.value}
          className={chipClass(
            value === option.value,
            option.count === 0 && value !== option.value
          )}
        >
          <input
            type="radio"
            name={name}
            className="tw-sr-only"
            checked={value === option.value}
            disabled={option.count === 0 && value !== option.value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
          <span
            className={`tw-tabular-nums ${value === option.value ? "tw-text-iron-700" : "tw-text-iron-500"}`}
          >
            {formatInteger(locale, option.count)}
          </span>
        </label>
      ))}
    </div>
  );
}

const INPUT = `tw-min-h-11 tw-w-full tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-black tw-px-3 tw-text-base tw-text-iron-50 placeholder:tw-text-iron-600 ${FOCUS_RING}`;

function FilterPanel({
  rows,
  filters,
  setFilters,
  onNumberEnter,
  minDay,
  maxDay,
  prefix,
}: Readonly<{
  /** Keeps ids and radio groups apart when the panel is in the page twice. */
  prefix: string;
  rows: readonly SquiggleRow[];
  filters: Filters;
  setFilters: (next: Filters) => void;
  onNumberEnter: () => void;
  minDay: string;
  maxDay: string;
}>) {
  const types = facetCounts(rows, filters, "types", (row) => row.traits.type);
  const spectrums = facetCounts(
    rows,
    filters,
    "spectrums",
    (row) => row.traits.spectrum
  );
  const directions = facetCounts(
    rows,
    filters,
    "direction",
    (row) => row.traits.colorDirection
  );
  const phases = facetCounts(rows, filters, "phase", (row) => row.phase);
  const bands = facetCounts(rows, filters, "bands", (row) => row.startBand);
  const segments = facetCounts(
    rows,
    filters,
    "segments",
    (row) => row.traits.segments
  );
  const names = new Map<string, number>();
  for (const row of rows) {
    if (!matches(row, filters, "names")) continue;
    for (const name of row.community)
      names.set(name, (names.get(name) ?? 0) + 1);
  }
  return (
    <div className="tw-flex tw-flex-col tw-gap-7">
      <div>
        <label
          htmlFor={`${prefix}-number`}
          className="tw-mb-2 tw-block tw-text-sm tw-font-semibold tw-text-iron-100"
        >
          {t(locale, "museum.squiggle.explorer.number")}
        </label>
        <input
          id={`${prefix}-number`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="go"
          maxLength={4}
          placeholder="6529"
          aria-describedby={`${prefix}-number-hint`}
          value={filters.number}
          onChange={(event) =>
            setFilters({
              ...filters,
              number: event.target.value.replace(/\D/gu, "").slice(0, 4),
            })
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") onNumberEnter();
          }}
          className={INPUT}
        />
        <p
          id={`${prefix}-number-hint`}
          className="tw-m-0 tw-mt-2 tw-text-xs tw-leading-5 tw-text-iron-500"
        >
          {t(locale, "museum.squiggle.explorer.numberHint")}
        </p>
      </div>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.type")}>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {SQUIGGLE_TYPES.map((type) => (
            <Chip
              key={type}
              label={type}
              count={types.get(type) ?? 0}
              checked={filters.types.has(type)}
              onChange={() =>
                setFilters({ ...filters, types: toggled(filters.types, type) })
              }
            />
          ))}
        </div>
      </Fieldset>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.spectrum")}>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {SQUIGGLE_SPECTRUMS.map((value) => (
            <Chip
              key={value}
              label={value}
              count={spectrums.get(value) ?? 0}
              checked={filters.spectrums.has(value)}
              onChange={() =>
                setFilters({
                  ...filters,
                  spectrums: toggled(filters.spectrums, value),
                })
              }
            />
          ))}
        </div>
      </Fieldset>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.colour")}>
        <div className="tw-grid tw-grid-cols-6 tw-gap-2">
          {Array.from({ length: HUE_BANDS }, (_, band) => {
            const checked = filters.bands.has(band);
            const count = bands.get(band) ?? 0;
            const from = Math.ceil((band * 255) / HUE_BANDS);
            // The last band also holds hue 255, the same hue as 0.
            const to =
              band === HUE_BANDS - 1
                ? 255
                : Math.ceil(((band + 1) * 255) / HUE_BANDS) - 1;
            return (
              <label
                key={band}
                title={formatInteger(locale, count)}
                className={`tw-relative tw-flex tw-aspect-square tw-min-h-11 tw-cursor-pointer tw-items-end tw-justify-end tw-rounded-md tw-border-2 tw-border-solid tw-p-1 has-[:focus-visible]:tw-ring-2 has-[:focus-visible]:tw-ring-primary-400 ${
                  checked
                    ? "tw-border-white"
                    : count === 0
                      ? "tw-border-transparent tw-opacity-30"
                      : "tw-border-transparent hover:tw-border-iron-400"
                }`}
                style={{ background: hueStyle(bandMiddleHue(band)) }}
              >
                <input
                  type="checkbox"
                  className="tw-sr-only"
                  checked={checked}
                  disabled={!checked && count === 0}
                  onChange={() =>
                    setFilters({
                      ...filters,
                      bands: toggled(filters.bands, band),
                    })
                  }
                />
                <span className="tw-sr-only">
                  {t(locale, "museum.squiggle.explorer.colourBand", {
                    from,
                    to,
                    count: formatInteger(locale, count),
                  })}
                </span>
                {checked ? (
                  <span
                    aria-hidden="true"
                    className="tw-size-2.5 tw-rounded-full tw-bg-black tw-ring-2 tw-ring-white"
                  />
                ) : null}
              </label>
            );
          })}
        </div>
      </Fieldset>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.direction")}>
        <OneOf
          name={`${prefix}-direction`}
          value={filters.direction}
          options={(["Forward", "Reverse"] as const).map((value) => ({
            value,
            label: value,
            count: directions.get(value) ?? 0,
          }))}
          onChange={(direction) => setFilters({ ...filters, direction })}
        />
      </Fieldset>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.segments")}>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {Array.from({ length: 9 }, (_, offset) => 12 + offset).map(
            (value) => (
              <Chip
                key={value}
                label={String(value)}
                count={segments.get(value) ?? 0}
                checked={filters.segments.has(value)}
                onChange={() =>
                  setFilters({
                    ...filters,
                    segments: toggled(filters.segments, value),
                  })
                }
              />
            )
          )}
        </div>
      </Fieldset>
      <details
        open={filters.names.size > 0}
        className="tw-group/names tw-min-w-0"
      >
        <summary
          className={`tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-justify-between tw-gap-2 tw-text-sm tw-font-semibold tw-text-iron-100 [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`}
        >
          {filters.names.size === 0
            ? t(locale, "museum.squiggle.explorer.names")
            : t(locale, "museum.squiggle.explorer.namesCount", {
                count: filters.names.size,
              })}
          <span
            aria-hidden="true"
            className="tw-text-iron-500 group-open/names:tw-rotate-180"
          >
            ▾
          </span>
        </summary>
        <fieldset className="tw-m-0 tw-mt-2 tw-min-w-0 tw-border-0 tw-p-0">
          <legend className="tw-sr-only">
            {t(locale, "museum.squiggle.explorer.names")}
          </legend>
          <p className="tw-m-0 tw-mb-3 tw-text-xs tw-leading-5 tw-text-iron-500">
            {t(locale, "museum.squiggle.explorer.namesHint")}
          </p>
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            {COMMUNITY_TRAIT_NAMES.map((name) => (
              <Chip
                key={name}
                label={name}
                count={names.get(name) ?? 0}
                checked={filters.names.has(name)}
                onChange={() =>
                  setFilters({
                    ...filters,
                    names: toggled(filters.names, name),
                  })
                }
              />
            ))}
          </div>
        </fieldset>
      </details>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.phase")}>
        <OneOf
          name={`${prefix}-phase`}
          value={filters.phase}
          options={(["public", "reserved"] as const).map((value) => ({
            value,
            label: t(locale, `museum.squiggle.phase.${value}`),
            count: phases.get(value) ?? 0,
          }))}
          onChange={(phase) => setFilters({ ...filters, phase })}
        />
      </Fieldset>
      <Fieldset legend={t(locale, "museum.squiggle.explorer.dates")}>
        <div className="tw-grid tw-grid-cols-2 tw-gap-3">
          <label className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-text-xs tw-text-iron-400">
            {t(locale, "museum.squiggle.explorer.from")}
            <input
              type="date"
              min={minDay}
              max={maxDay}
              value={filters.from ?? ""}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  from: event.target.value === "" ? null : event.target.value,
                })
              }
              className={`${INPUT} tw-px-2 [color-scheme:dark]`}
            />
          </label>
          <label className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-text-xs tw-text-iron-400">
            {t(locale, "museum.squiggle.explorer.to")}
            <input
              type="date"
              min={minDay}
              max={maxDay}
              value={filters.to ?? ""}
              onChange={(event) =>
                setFilters({
                  ...filters,
                  to: event.target.value === "" ? null : event.target.value,
                })
              }
              className={`${INPUT} tw-px-2 [color-scheme:dark]`}
            />
          </label>
        </div>
      </Fieldset>
    </div>
  );
}

function SortSelect({
  value,
  onChange,
}: Readonly<{ value: SortOrder; onChange: (value: SortOrder) => void }>) {
  return (
    <label className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-text-iron-300">
      <span className="tw-whitespace-nowrap">
        {t(locale, "museum.squiggle.explorer.order")}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as SortOrder)}
        className={`tw-min-h-11 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-black tw-px-2 tw-text-sm tw-text-iron-50 ${FOCUS_RING}`}
      >
        {SORT_ORDERS.map((order) => (
          <option key={order} value={order}>
            {t(locale, `museum.squiggle.explorer.sort.${order}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

function SquiggleCard({ row }: Readonly<{ row: SquiggleRow }>) {
  const held = row.id === MUSEUM_TOKEN;
  return (
    <Link
      href={squiggleRoutes.token(row.id)}
      prefetch={false}
      className={`tw-group tw-block tw-min-w-0 tw-no-underline ${FOCUS_RING}`}
    >
      <div
        className={`tw-overflow-hidden tw-rounded-md tw-ring-1 ${
          held ? "tw-ring-2 tw-ring-primary-300" : "tw-ring-iron-800"
        } group-hover:tw-ring-iron-400`}
      >
        <SquiggleImage
          hash={row.hash}
          label={t(locale, "museum.squiggle.explorer.cardLabel", {
            number: row.id,
            type: row.traits.type,
          })}
        />
      </div>
      <span className="tw-mt-2 tw-flex tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-2 tw-text-sm">
        <span className="tw-font-medium tw-tabular-nums tw-text-iron-100 group-hover:tw-text-white">
          {`#${row.id}`}
        </span>
        <span className="tw-truncate tw-text-xs tw-text-iron-500">
          {held
            ? t(locale, "museum.squiggle.explorer.inCollection")
            : row.traits.type}
        </span>
      </span>
    </Link>
  );
}

function SquiggleGrid({ rows }: Readonly<{ rows: readonly SquiggleRow[] }>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const element = listRef.current;
    if (element === null) return undefined;
    const measure = () => {
      setWidth(element.clientWidth);
      setOffset(element.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const columns = Math.max(2, Math.floor((width + GAP) / (MIN_CARD + GAP)));
  const cardWidth = width > 0 ? (width - GAP * (columns - 1)) / columns : 0;
  const rowHeight = (cardWidth * 2) / 3 + CAPTION + GAP;
  const lines = Math.ceil(rows.length / columns);
  const virtualizer = useWindowVirtualizer({
    count: width > 0 ? lines : 0,
    estimateSize: () => rowHeight,
    overscan: 3,
    scrollMargin: offset,
  });
  useEffect(() => {
    virtualizer.measure();
  }, [rowHeight, virtualizer]);
  return (
    <div ref={listRef} className="tw-min-w-0">
      <ul
        className="tw-relative tw-m-0 tw-list-none tw-p-0"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((line) => (
          <li
            key={line.key}
            className="tw-absolute tw-left-0 tw-top-0 tw-grid tw-w-full"
            style={{
              transform: `translateY(${line.start - virtualizer.options.scrollMargin}px)`,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              columnGap: GAP,
            }}
          >
            {rows
              .slice(line.index * columns, line.index * columns + columns)
              .map((row) => (
                <SquiggleCard key={row.id} row={row} />
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function dayOf(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

/**
 * All 10,000 Chromie Squiggles, filtered by the traits the script gives
 * them and by when they were minted. The filters live in the address, so a
 * filtered view can be shared and the Back button returns to it.
 */
export function SquiggleExplorer() {
  const [loaded, retry] = useSquiggleIndex();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFiltersState] = useState<Filters>(() =>
    parseFilters(new URLSearchParams(searchParams.toString()))
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const rows = useMemo(
    () => (loaded.state === "ready" ? buildRows(loaded.index) : []),
    [loaded]
  );
  const shown = useMemo(() => applyFilters(rows, filters), [rows, filters]);

  const setFilters = useCallback(
    (next: Filters) => {
      setFiltersState(next);
      const query = filtersToQuery(next);
      router.replace(query === "" ? pathname : `${pathname}?${query}`, {
        scroll: false,
      });
    },
    [pathname, router]
  );

  const openNumber = useCallback(() => {
    const value = filters.number;
    if (value === "" || Number(value) >= rows.length) return;
    if (shown.length === 1 && String(shown[0]?.id) === value) {
      router.push(squiggleRoutes.token(Number(value)));
    }
  }, [filters.number, rows.length, router, shown]);

  if (loaded.state === "failed") {
    return (
      <div className="tw-flex tw-flex-col tw-items-start tw-gap-4 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-6">
        <p className="tw-m-0 tw-text-iron-200">
          {t(locale, "museum.squiggle.explorer.unavailable")}
        </p>
        <button type="button" onClick={retry} className={QUIET_BUTTON}>
          {t(locale, "museum.squiggle.explorer.retry")}
        </button>
      </div>
    );
  }

  const index = loaded.state === "ready" ? loaded.index : null;
  const minted = index?.minted ?? [];
  const minDay = minted.length > 0 ? dayOf(Math.min(...minted)) : "2020-11-27";
  const maxDay = minted.length > 0 ? dayOf(Math.max(...minted)) : "2026-12-31";
  const active = activeFilterCount(filters);
  const panel = (prefix: string) => (
    <FilterPanel
      prefix={prefix}
      rows={rows}
      filters={filters}
      setFilters={setFilters}
      onNumberEnter={openNumber}
      minDay={minDay}
      maxDay={maxDay}
    />
  );
  const clear =
    active === 0 ? null : (
      <button
        type="button"
        onClick={() => setFilters({ ...NO_FILTERS, sort: filters.sort })}
        className={`${TEXT_LINK} tw-min-h-11 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
      >
        {t(locale, "museum.squiggle.explorer.clear")}
      </button>
    );

  return (
    <div className="tw-grid tw-min-w-0 tw-gap-8 lg:tw-grid-cols-[17rem_minmax(0,1fr)]">
      <aside
        aria-label={t(locale, "museum.squiggle.explorer.filters")}
        className="tw-hidden lg:tw-block"
      >
        <div className="tw-sticky tw-top-24 tw-max-h-[calc(100svh-7rem)] tw-overflow-y-auto tw-pb-6 tw-pr-2">
          {panel("squiggle-side")}
          <div className="tw-mt-6">{clear}</div>
        </div>
      </aside>
      <dialog
        ref={dialog}
        aria-label={t(locale, "museum.squiggle.explorer.filters")}
        className="tw-m-0 tw-h-[100svh] tw-max-h-none tw-w-full tw-max-w-none tw-border-0 tw-bg-black tw-p-0 tw-text-iron-100 backdrop:tw-bg-black/70 lg:tw-hidden"
      >
        <div className="tw-flex tw-h-full tw-flex-col">
          <div className="tw-flex tw-items-center tw-justify-between tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-2">
            <h2 className="tw-m-0 tw-text-lg tw-font-semibold">
              {t(locale, "museum.squiggle.explorer.filters")}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className={`${QUIET_BUTTON} tw-border-transparent`}
            >
              <XMarkIcon aria-hidden="true" className="tw-size-5" />
              <span className="tw-sr-only">
                {t(locale, "museum.squiggle.explorer.close")}
              </span>
            </button>
          </div>
          <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-px-4 tw-py-5">
            {panel("squiggle-sheet")}
          </div>
          <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3">
            {clear ?? <span />}
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className={`${QUIET_BUTTON} tw-border-iron-100 tw-bg-iron-100 tw-text-black hover:tw-text-black`}
            >
              {t(locale, "museum.squiggle.explorer.showCount", {
                count: formatInteger(locale, shown.length),
              })}
            </button>
          </div>
        </div>
      </dialog>
      <div className="tw-min-w-0">
        <div className="tw-mb-5 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
          <p
            role="status"
            className="tw-m-0 tw-text-sm tw-tabular-nums tw-text-iron-300"
          >
            {index === null
              ? " "
              : active === 0
                ? t(locale, "museum.squiggle.explorer.countAll", {
                    total: formatInteger(locale, rows.length),
                  })
                : t(locale, "museum.squiggle.explorer.count", {
                    shown: formatInteger(locale, shown.length),
                    total: formatInteger(locale, rows.length),
                  })}
          </p>
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.showModal()}
              className={`${QUIET_BUTTON} lg:tw-hidden`}
            >
              <AdjustmentsHorizontalIcon
                aria-hidden="true"
                className="tw-size-4"
              />
              {active === 0
                ? t(locale, "museum.squiggle.explorer.filters")
                : t(locale, "museum.squiggle.explorer.filtersCount", {
                    count: active,
                  })}
            </button>
            <SortSelect
              value={filters.sort}
              onChange={(sort) => setFilters({ ...filters, sort })}
            />
          </div>
        </div>
        {index === null ? (
          <div
            aria-busy="true"
            className="tw-grid tw-grid-cols-2 tw-gap-4 sm:tw-grid-cols-3 xl:tw-grid-cols-5"
          >
            {Array.from({ length: 15 }, (_, key) => (
              <div
                key={key}
                className="tw-aspect-[3/2] tw-rounded-md tw-bg-iron-900"
              />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <p className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-6 tw-text-iron-300">
            {t(locale, "museum.squiggle.explorer.none")}
          </p>
        ) : (
          <SquiggleGrid rows={shown} />
        )}
      </div>
    </div>
  );
}
