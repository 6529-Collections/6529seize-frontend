"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useId } from "react";
import { FOCUS_RING, QUIET_BUTTON } from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import {
  SQUIGGLE_TYPES,
  type SquiggleParams,
  type SquiggleType,
} from "@/lib/museum/squiggle/script";
import { decimal, reversedDirection, typeChanges } from "./stepModel";

function ByteSlider({
  label,
  byte,
  value,
  valueText,
  onChange,
}: Readonly<{
  label: string;
  byte: number;
  value: number;
  valueText: string;
  onChange: (value: number) => void;
}>) {
  const locale = useBrowserLocale();

  const id = useId();
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3">
        <label
          htmlFor={id}
          className="tw-text-sm tw-font-semibold tw-text-iron-100"
        >
          {label}
          <span className="tw-ml-2 tw-font-normal tw-text-iron-500">
            {t(locale, "museum.squiggle.steps.param.byte", { number: byte })}
          </span>
        </label>
        <output
          htmlFor={id}
          className="tw-text-sm tw-tabular-nums tw-text-iron-200"
        >
          {valueText}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={255}
        step={1}
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.target.value))}
        className={`tw-h-11 tw-w-full tw-cursor-pointer tw-accent-iron-200 ${FOCUS_RING}`}
      />
    </div>
  );
}

/**
 * Controls that change one byte of the hash each: the line's length and
 * height, its colour, and its type. The line is drawn again at once.
 */
export function ChangesPanel({
  params,
  onBytes,
}: Readonly<{
  params: SquiggleParams;
  onBytes: (changes: Record<number, number>) => void;
}>) {
  const locale = useBrowserLocale();

  const bytes = params.bytes;
  const set = (index: number) => (value: number) => onBytes({ [index]: value });
  const typeButton = (type: SquiggleType) => {
    const current = params.type === type;
    return (
      <button
        key={type}
        type="button"
        aria-pressed={current}
        onClick={() => onBytes(typeChanges(bytes, type))}
        className={`tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-full tw-border tw-border-solid tw-px-3.5 tw-text-sm ${
          current
            ? "tw-border-iron-200 tw-bg-iron-100 tw-font-semibold tw-text-black"
            : "tw-border-iron-700 tw-bg-transparent tw-text-iron-200 hover:tw-border-iron-400 hover:tw-text-white"
        } ${FOCUS_RING}`}
      >
        {type}
      </button>
    );
  };
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-5">
      <ByteSlider
        label={t(locale, "museum.squiggle.steps.param.segments")}
        byte={26}
        value={bytes[26]!}
        valueText={t(locale, "museum.squiggle.steps.param.segmentsValue", {
          segments: decimal(params.segments, 2, locale),
          spans: params.spans,
        })}
        onChange={set(26)}
      />
      <ByteSlider
        label={t(locale, "museum.squiggle.steps.param.ht")}
        byte={27}
        value={bytes[27]!}
        valueText={decimal(params.ht, 3, locale)}
        onChange={set(27)}
      />
      <ByteSlider
        label={t(locale, "museum.squiggle.steps.param.spread")}
        byte={28}
        value={bytes[28]!}
        valueText={decimal(params.spread, 2, locale)}
        onChange={set(28)}
      />
      <ByteSlider
        label={t(locale, "museum.squiggle.steps.param.startHue")}
        byte={29}
        value={bytes[29]!}
        valueText={String(bytes[29]!)}
        onChange={set(29)}
      />
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        <p className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100">
          {t(locale, "museum.squiggle.steps.param.direction")}
          <span className="tw-ml-2 tw-font-normal tw-text-iron-500">
            {t(locale, "museum.squiggle.steps.param.byte", { number: 30 })}
          </span>
          <span className="tw-ml-3 tw-font-normal tw-text-iron-200">
            {t(
              locale,
              params.reverse
                ? "museum.squiggle.steps.param.reverse"
                : "museum.squiggle.steps.param.forward"
            )}
          </span>
        </p>
        <button
          type="button"
          onClick={() => onBytes({ 30: reversedDirection(bytes[30]!) })}
          className={QUIET_BUTTON}
        >
          {t(
            locale,
            params.reverse
              ? "museum.squiggle.steps.param.toForward"
              : "museum.squiggle.steps.param.toReverse"
          )}
        </button>
      </div>
      <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
        <legend className="tw-mb-2 tw-p-0 tw-text-sm tw-font-semibold tw-text-iron-100">
          {t(locale, "museum.squiggle.steps.param.type")}
          <span className="tw-ml-2 tw-font-normal tw-text-iron-500">
            {t(locale, "museum.squiggle.steps.param.bytes", {
              numbers: "22, 23, 24, 31",
            })}
          </span>
        </legend>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {SQUIGGLE_TYPES.map(typeButton)}
        </div>
      </fieldset>
    </div>
  );
}
