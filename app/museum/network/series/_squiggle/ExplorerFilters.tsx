"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { ReactNode } from "react";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { hueStyle, SQUIGGLE_TYPES } from "@/lib/museum/squiggle/script";
import { SQUIGGLE_SPECTRUMS } from "@/lib/museum/squiggle/traits";
import {
  bandMiddleHue,
  COMMUNITY_TRAIT_NAMES,
  facetCounts,
  matches,
  HUE_BANDS,
  SORT_ORDERS,
  toggled,
  type Filters,
  type SortOrder,
  type SquiggleRow,
} from "./explorerModel";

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

/** A hue band's border: chosen, empty, or one to choose. */
function bandClass(checked: boolean, count: number): string {
  if (checked) return "tw-border-white";
  if (count === 0) return "tw-border-transparent tw-opacity-30";
  return "tw-border-transparent group-hover:tw-border-iron-400";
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
  const locale = useBrowserLocale();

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
  const locale = useBrowserLocale();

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

export function FilterPanel({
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
  const locale = useBrowserLocale();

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
        <p className="tw-m-0 tw-mb-3 tw-text-xs tw-leading-5 tw-text-iron-500">
          {t(locale, "museum.squiggle.explorer.colourHint")}
        </p>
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
                className="tw-group tw-relative tw-flex tw-min-w-0 tw-cursor-pointer tw-flex-col tw-items-center tw-gap-1 tw-rounded-md has-[:focus-visible]:tw-ring-2 has-[:focus-visible]:tw-ring-primary-400"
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
                    from: formatInteger(locale, from),
                    to: formatInteger(locale, to),
                    count: formatInteger(locale, count),
                  })}
                </span>
                <span
                  aria-hidden="true"
                  className={`tw-flex tw-aspect-square tw-min-h-11 tw-w-full tw-items-end tw-justify-end tw-rounded-md tw-border-2 tw-border-solid tw-p-1 ${bandClass(
                    checked,
                    count
                  )}`}
                  style={{ background: hueStyle(bandMiddleHue(band)) }}
                >
                  {checked ? (
                    <span className="tw-size-2.5 tw-rounded-full tw-bg-black tw-ring-2 tw-ring-white" />
                  ) : null}
                </span>
                {/* The count, as the other filters show theirs; screen readers hear it in the band's label. */}
                <span
                  aria-hidden="true"
                  className={`tw-text-xs tw-tabular-nums ${
                    count === 0 ? "tw-text-iron-600" : "tw-text-iron-400"
                  }`}
                >
                  {formatInteger(locale, count)}
                </span>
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
                label={formatInteger(locale, value)}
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
                count: formatInteger(locale, filters.names.size),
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

export function SortSelect({
  value,
  onChange,
}: Readonly<{ value: SortOrder; onChange: (value: SortOrder) => void }>) {
  const locale = useBrowserLocale();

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
