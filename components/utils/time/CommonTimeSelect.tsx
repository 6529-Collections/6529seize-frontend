"use client";

import { formatDate } from "@/i18n/format";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEventHandler,
} from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { Time } from "@/helpers/time";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import CommonInput from "../input/CommonInput";
import { NUMBER_INPUT_WITHOUT_SPIN_BUTTONS } from "../input/number-input-styles";
import CommonDropdown from "../select/dropdown/CommonDropdown";
import {
  getExpiryMillis,
  getTimeModeItems,
  getTimeModeLabel,
  TimeMode,
} from "./common-time-select.helpers";

export default function CommonTimeSelect({
  currentTime,
  onMillis,
  disabled = false,
  inline = false,
  size = "md",
  layout = "stacked",
  timeMode: controlledTimeMode,
  onTimeModeChange,
  onTimeModeClick,
}: {
  readonly currentTime: number | null;
  readonly onMillis: (millis: number) => void;
  readonly disabled?: boolean | undefined;
  readonly inline?: boolean | undefined;
  readonly size?: "sm" | "md" | undefined;
  readonly layout?: "stacked" | "row" | undefined;
  readonly timeMode?: TimeMode | undefined;
  readonly onTimeModeChange?: ((mode: TimeMode) => void) | undefined;
  readonly onTimeModeClick?: MouseEventHandler<HTMLButtonElement> | undefined;
}) {
  const hours = currentTime
    ? +Time.millis(currentTime).diffFromNow().toHours().toFixed(0)
    : 0;
  const [value, setValue] = useState<number>(hours);

  const [localTimeMode, setLocalTimeMode] = useState<TimeMode>(TimeMode.HOURS);
  const locale = useBrowserLocale();
  const timeModeItems = useMemo(() => getTimeModeItems(locale), [locale]);
  const timeMode = controlledTimeMode ?? localTimeMode;
  const timeModeLabel = getTimeModeLabel(locale, timeMode);
  const selectTimeMode = (mode: TimeMode) => {
    if (controlledTimeMode === undefined) setLocalTimeMode(mode);
    onTimeModeChange?.(mode);
  };

  const expiryMillis = useMemo(
    () => getExpiryMillis(timeMode, value),
    [timeMode, value]
  );
  const expiresAt = formatDate(locale, expiryMillis, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  // The parent also controls the unit from the mobile sheet. Publish the same
  // instant we display on mount and on edits, even if the callback changes.
  const expiryListener = useRef<typeof onMillis | null>(null);
  useEffect(() => {
    expiryListener.current = onMillis;
  }, [onMillis]);
  useEffect(() => {
    expiryListener.current?.(expiryMillis);
  }, [expiryMillis]);

  const timeModeTrigger = onTimeModeClick ? (
    <button
      type="button"
      onClick={onTimeModeClick}
      disabled={disabled}
      aria-haspopup="menu"
      aria-label={t(locale, "user.proxy.selectedTimeMode", {
        unit: timeModeLabel,
      })}
      className={`tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-border-0 tw-px-3 tw-text-iron-50 tw-ring-1 tw-ring-inset tw-ring-iron-700 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400 active:tw-bg-iron-800 disabled:tw-opacity-50 ${layout === "row" ? "tw-h-11 tw-bg-iron-900 tw-text-base" : "tw-h-10 tw-bg-iron-800 tw-text-sm"}`}
    >
      <span className="tw-truncate">{timeModeLabel}</span>
      <ChevronDownIcon
        className="tw-size-4 tw-flex-none tw-text-iron-400"
        strokeWidth={2}
        aria-hidden="true"
      />
    </button>
  ) : null;

  if (layout === "row") {
    return (
      <div className="tw-ml-auto tw-flex tw-max-w-full tw-flex-col tw-items-end tw-gap-y-2">
        <div className="tw-flex tw-items-center tw-gap-2">
          <div
            className={`tw-w-[72px] [&_input]:tw-text-right ${NUMBER_INPUT_WITHOUT_SPIN_BUTTONS}`}
          >
            <CommonInput
              aria-label={timeModeLabel}
              value={value.toString()}
              inputType="number"
              disabled={disabled}
              onChange={(newV) => setValue(Number.parseInt(newV ?? "0"))}
              placeholder={t(locale, "user.proxy.time")}
              theme="dark"
            />
          </div>
          <div className="tw-w-[124px] desktop-hover:[&_button[aria-haspopup]:enabled:hover]:tw-text-iron-50 desktop-hover:[&_button[aria-haspopup]:enabled:hover]:tw-ring-iron-600 [&_button[aria-haspopup]]:tw-bg-iron-900 [&_button[aria-haspopup]]:tw-text-iron-50 [&_button[aria-haspopup]]:tw-ring-iron-700">
            {timeModeTrigger ?? (
              <CommonDropdown
                items={timeModeItems}
                activeItem={timeMode}
                disabled={disabled}
                filterLabel={t(locale, "user.proxy.timeMode")}
                metrics={{ height: 44, left: 12, right: 36, text: "base" }}
                setSelected={selectTimeMode}
              />
            )}
          </div>
        </div>
        {!disabled && (
          <div className="tw-flex tw-items-center tw-gap-x-1.5 tw-text-right">
            <svg
              className="tw-size-4 tw-flex-none tw-text-iron-400"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M12 6V12L16 14M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="tw-space-x-1 tw-text-[13px] tw-font-medium">
              <span className="tw-text-iron-400">
                {t(locale, "user.proxy.expiresAt")}
              </span>
              <span className="tw-text-iron-300">{expiresAt}</span>
            </span>
          </div>
        )}
      </div>
    );
  }

  const fieldWidth = onTimeModeClick ? "tw-w-full" : "tw-w-full lg:tw-w-40";
  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-gap-y-3">
      <div
        className={`tw-flex tw-flex-col tw-gap-4 ${onTimeModeClick ? "" : "md:tw-flex-row md:tw-items-center"}`}
      >
        <div
          className={`tw-flex tw-w-full tw-flex-col tw-gap-4 ${onTimeModeClick ? "" : "sm:tw-flex-row sm:tw-items-center md:tw-w-auto"}`}
        >
          <div className={`${fieldWidth} ${NUMBER_INPUT_WITHOUT_SPIN_BUTTONS}`}>
            <CommonInput
              aria-label={timeModeLabel}
              value={value.toString()}
              inputType="number"
              disabled={disabled}
              onChange={(newV) => setValue(Number.parseInt(newV ?? "0"))}
              placeholder={t(locale, "user.proxy.time")}
              theme="light"
              size={size}
            />
          </div>
          <div
            className={`${fieldWidth} desktop-hover:[&_button[aria-haspopup]:enabled:hover]:tw-text-iron-50 desktop-hover:[&_button[aria-haspopup]:enabled:hover]:tw-ring-iron-600 [&_button[aria-haspopup]]:tw-bg-iron-800 [&_button[aria-haspopup]]:tw-text-iron-50 [&_button[aria-haspopup]]:tw-ring-iron-700`}
          >
            {timeModeTrigger ?? (
              <CommonDropdown
                items={timeModeItems}
                activeItem={timeMode}
                disabled={disabled}
                filterLabel={t(locale, "user.proxy.timeMode")}
                theme="light"
                size="sm"
                metrics={{ height: 40, left: 12, right: 36, text: "sm" }}
                setSelected={selectTimeMode}
              />
            )}
          </div>
        </div>
        {inline && (
          <div
            className={`${
              disabled ? "tw-hidden tw-opacity-50" : ""
            } tw-flex tw-items-center tw-gap-x-1.5`}
          >
            <svg
              className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-text-iron-400"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M12 6V12L16 14M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="tw-space-x-1 tw-text-xs tw-font-medium tw-text-iron-400">
              <span>{t(locale, "user.proxy.expiresAt")}</span>
              <span className="tw-font-semibold tw-text-iron-300">
                {expiresAt}
              </span>
            </span>
          </div>
        )}
      </div>
      {!inline && (
        <div
          className={`${
            disabled ? "tw-hidden tw-opacity-50" : ""
          } tw-flex tw-items-center tw-gap-x-1.5`}
        >
          <svg
            className="tw-h-4 tw-w-4 tw-text-iron-400"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 6V12L16 14M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="tw-space-x-1 tw-text-xs tw-font-medium tw-text-iron-400">
            <span>{t(locale, "user.proxy.expiresAt")}</span>
            <span className="tw-font-semibold tw-text-iron-300">
              {expiresAt}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
