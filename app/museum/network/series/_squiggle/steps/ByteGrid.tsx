"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import {
  FOCUS_RING,
  LIST_LINK,
  QUIET_BUTTON,
} from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import type {
  SquiggleParams,
  SquiggleType,
} from "@/lib/museum/squiggle/script";
import { byteKey, byteRole, ROLE_FAMILY, type RoleFamily } from "./stepModel";
import { byteCellLabel, byteDecision } from "./stepText";

/** The top bar of a cell and the key's swatch, by family. */
const BAR: Readonly<Record<RoleFamily, string>> = {
  heights: "tw-border-t-sky-400",
  type: "tw-border-t-rose-400",
  shape: "tw-border-t-emerald-400",
  colour: "tw-border-t-amber-300",
  unread: "tw-border-t-iron-500",
};

/** A cell's border, ground and text: chosen, lit by the step, or neither. */
function cellStateClass(isSelected: boolean, isLit: boolean): string {
  if (isSelected) {
    return "tw-border-x-iron-50 tw-border-b-iron-50 tw-bg-iron-800 tw-text-white";
  }
  if (isLit) {
    return "tw-border-x-iron-700 tw-border-b-iron-700 tw-bg-iron-900 tw-text-iron-50 hover:tw-border-x-iron-400 hover:tw-border-b-iron-400";
  }
  return "tw-border-x-iron-800 tw-border-b-iron-800 tw-bg-iron-950 tw-text-iron-400 hover:tw-border-x-iron-500 hover:tw-border-b-iron-500";
}

const SWATCH: Readonly<Record<RoleFamily, string>> = {
  heights: "tw-bg-sky-400",
  type: "tw-bg-rose-400",
  shape: "tw-bg-emerald-400",
  colour: "tw-bg-amber-300",
  unread: "tw-border tw-border-dashed tw-border-iron-500 tw-bg-transparent",
};

/** The types each type byte can make, for links to the types room. */
const BYTE_TYPES: Readonly<Record<number, readonly SquiggleType[]>> = {
  22: ["Pipe", "Fuzzy"],
  23: ["Bold"],
  24: ["Ribbed"],
  31: ["Slinky", "Pipe"],
};

export function typeHref(type: SquiggleType): string {
  return `${squiggleRoutes.room("types")}#type-${type.toLowerCase()}`;
}

export function typeLinkText(
  type: SquiggleType,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, "museum.squiggle.steps.type.link", {
    type,
    room: t(locale, "museum.squiggle.room.types"),
  });
}

function hex(value: number): string {
  return value.toString(16).padStart(2, "0");
}

/**
 * The hash's thirty-two bytes in rows of two, four or eight, coloured by
 * what each sets and lit when the step reads it.
 * Arrow keys select the byte that the panel below explains and edits.
 */
export function ByteGrid({
  params,
  original,
  selected,
  lit,
  onSelect,
}: Readonly<{
  params: SquiggleParams;
  /** The token's own bytes, before any change. */
  original: readonly number[];
  selected: number;
  lit: ReadonlySet<number>;
  onSelect: (index: number) => void;
}>) {
  const locale = useBrowserLocale();

  const cells = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { gridTemplateColumns } = getComputedStyle(event.currentTarget);
    const columns = gridTemplateColumns.split(" ").length;
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
    };
    let target: number | null = null;
    if (event.key in moves) target = selected + moves[event.key]!;
    if (event.key === "Home") target = 0;
    if (event.key === "End") target = 31;
    if (target === null) return;
    event.preventDefault();
    const next = Math.min(31, Math.max(0, target));
    onSelect(next);
    cells.current[next]?.focus();
  };

  return (
    <div className="tw-min-w-0 tw-@container">
      <div
        role="radiogroup"
        aria-label={t(locale, "museum.squiggle.steps.bytes.grid")}
        onKeyDown={onKeyDown}
        className="tw-grid tw-grid-cols-2 tw-gap-1.5 @[10rem]:tw-grid-cols-4 sm:@[20rem]:tw-grid-cols-8"
      >
        {params.bytes.map((value, index) => {
          const family = ROLE_FAMILY[byteRole(params, index)];
          const isLit = lit.has(index);
          const isSelected = index === selected;
          const changed = value !== original[index];
          return (
            <button
              key={index}
              ref={(cell) => {
                cells.current[index] = cell;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={byteCellLabel(
                params,
                index,
                original[index]!,
                locale
              )}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(index)}
              className={`tw-relative tw-flex tw-min-h-14 tw-min-w-0 tw-flex-col tw-items-center tw-justify-center tw-gap-0.5 tw-rounded-sm tw-border tw-border-t-[3px] tw-border-solid tw-px-0.5 tw-py-1.5 ${BAR[family]} ${cellStateClass(
                isSelected,
                isLit
              )} ${family === "unread" ? "tw-border-dashed" : ""} ${FOCUS_RING}`}
            >
              <span
                aria-hidden="true"
                className="tw-text-[0.6875rem] tw-tabular-nums tw-leading-none tw-text-iron-400"
              >
                {index}
              </span>
              <span
                aria-hidden="true"
                className={`tw-font-mono tw-text-sm tw-font-semibold tw-leading-tight ${changed ? "tw-text-primary-300" : ""}`}
              >
                {hex(value)}
              </span>
              <span
                aria-hidden="true"
                className="tw-text-xs tw-tabular-nums tw-leading-tight"
              >
                {value}
              </span>
              {changed ? (
                <span
                  aria-hidden="true"
                  className="tw-absolute tw-right-1 tw-top-1 tw-size-1.5 tw-rounded-full tw-bg-primary-300"
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-wrap tw-gap-x-4 tw-gap-y-1.5 tw-p-0 tw-text-xs tw-text-iron-400">
        {byteKey(params)
          .filter((entry) => entry.from <= entry.to)
          .map((entry) => (
            <li
              key={`${entry.family}-${entry.from}`}
              className="tw-flex tw-items-center tw-gap-1.5"
            >
              <span
                aria-hidden="true"
                className={`tw-size-2.5 tw-shrink-0 tw-rounded-sm ${SWATCH[entry.family]}`}
              />
              <span className="tw-tabular-nums">
                {entry.from === entry.to
                  ? entry.from
                  : t(locale, "museum.squiggle.steps.range", {
                      from: entry.from,
                      to: entry.to,
                    })}
              </span>
              <span>
                {t(locale, `museum.squiggle.steps.family.${entry.family}`)}
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}

/**
 * The chosen byte: what it decides, with the numbers that follow from it,
 * and a stepper that changes it.
 */
export function ByteDetail({
  params,
  index,
  original,
  onChange,
}: Readonly<{
  params: SquiggleParams;
  index: number;
  original: number;
  onChange: (index: number, value: number) => void;
}>) {
  const locale = useBrowserLocale();

  const inputId = useId();
  const value = params.bytes[index]!;
  // What the visitor is typing, kept until it leaves the field.
  const [draft, setDraft] = useState<string | null>(null);
  const types = BYTE_TYPES[index] ?? [];
  const stepButton = `${QUIET_BUTTON} tw-w-11 tw-px-0 tw-text-lg`;
  return (
    <div className="tw-mt-5 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-4">
      <p className="tw-m-0 tw-break-words tw-text-base tw-leading-7 tw-text-iron-100">
        {byteDecision(params, index, locale)}
      </p>
      {types.length === 0 ? null : (
        <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-p-0 tw-text-sm">
          {types.map((type) => (
            <li key={type}>
              <Link href={typeHref(type)} className={LIST_LINK}>
                {typeLinkText(type, locale)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-end tw-gap-2">
        <div className="tw-flex tw-min-w-0 tw-max-w-full tw-flex-col tw-gap-1.5">
          <label
            htmlFor={inputId}
            className="tw-text-sm tw-font-semibold tw-text-iron-100"
          >
            {t(locale, "museum.squiggle.steps.edit.label", { number: index })}
          </label>
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                onChange(index, value - 1);
              }}
              disabled={value <= 0}
              aria-label={t(locale, "museum.squiggle.steps.edit.down", {
                number: index,
              })}
              className={stepButton}
            >
              <span aria-hidden="true">−</span>
            </button>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={0}
              max={255}
              step={1}
              value={draft ?? value}
              onChange={(event) => {
                const text = event.target.value;
                setDraft(text);
                const next = Number(text);
                if (text !== "" && Number.isInteger(next)) {
                  onChange(index, next);
                }
              }}
              onBlur={() => setDraft(null)}
              className="tw-min-h-11 tw-w-20 tw-rounded-md tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-950 tw-px-3 tw-text-base tw-tabular-nums tw-text-iron-50 focus-visible:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            />
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                onChange(index, value + 1);
              }}
              disabled={value >= 255}
              aria-label={t(locale, "museum.squiggle.steps.edit.up", {
                number: index,
              })}
              className={stepButton}
            >
              <span aria-hidden="true">+</span>
            </button>
          </div>
        </div>
        {value === original ? null : (
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              onChange(index, original);
            }}
            className={QUIET_BUTTON}
          >
            {t(locale, "museum.squiggle.steps.edit.reset", { value: original })}
          </button>
        )}
      </div>
    </div>
  );
}
