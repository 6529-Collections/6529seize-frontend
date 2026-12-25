import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/date-controls";
import { useId, useMemo, type ChangeEvent } from "react";

interface TimePickerProps {
  readonly hours: number;
  readonly minutes: number;
  readonly onTimeChange: (hours: number, minutes: number) => void;
  readonly minTime?: { hours: number; minutes: number } | null | undefined;
  readonly disabled?: boolean;
  readonly variant?: "default" | "flat";
}

const TIME_OPTIONS = [
  { hours: 0, minutes: 0 },
  { hours: 6, minutes: 0 },
  { hours: 9, minutes: 0 },
  { hours: 12, minutes: 0 },
  { hours: 15, minutes: 0 },
  { hours: 18, minutes: 0 },
  { hours: 21, minutes: 0 },
  { hours: 23, minutes: 59 },
] as const;

// These values are wall-clock times. Use a fixed zone to keep the hour intact.
function clockTime(hours: number, minutes = 0) {
  return Date.UTC(2000, 0, 1, hours, minutes);
}

export default function TimePicker({
  hours,
  minutes,
  onTimeChange,
  minTime = null,
  disabled = false,
  variant = "default",
}: TimePickerProps) {
  const locale = useBrowserLocale();
  const isFlat = variant === "flat";
  const baseId = useId();
  const hoursInputId = `${baseId}-hours`;
  const minutesInputId = `${baseId}-minutes`;
  const minTimeDescriptionId = minTime ? `${baseId}-min-time` : undefined;
  const { hourFormat, timeFormat } = useMemo(() => {
    const options = {
      timeZone: "UTC",
      hourCycle: "h12",
      hour: "numeric",
    } as const;
    return {
      hourFormat: new Intl.DateTimeFormat(locale, options),
      timeFormat: new Intl.DateTimeFormat(locale, {
        ...options,
        minute: "2-digit",
      }),
    };
  }, [locale]);
  const minTimeDescription =
    minTime === null
      ? undefined
      : t(locale, "interface.timePickerEarliest", {
          time: timeFormat.format(clockTime(minTime.hours, minTime.minutes)),
        });
  const dayPeriod = hourFormat
    .formatToParts(clockTime(hours))
    .find((part) => part.type === "dayPeriod")?.value;

  const periodLabel = t(locale, "dateControls.timePicker.togglePeriod");
  const periodId = `${baseId}-day-period`;
  const toggleAmPm = () => {
    if (disabled) return;
    const newHours = hours >= 12 ? hours - 12 : hours + 12;
    if (isTimeDisabled(newHours, minutes)) return;
    onTimeChange(newHours, minutes);
  };

  const isPm = hours >= 12;

  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;

  // Check if a time is disabled based on minTime
  const isTimeDisabled = (h: number, m: number) => {
    if (!minTime) return false;

    // Compare hours first
    if (h < minTime.hours) return true;
    // If hours are equal, compare minutes
    if (h === minTime.hours && m < minTime.minutes) return true;

    return false;
  };

  const onHoursChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const val = parseInt(e.target.value, 10);
    if (isNaN(val)) return;
    const newHours = isPm ? (val === 12 ? 12 : val + 12) : val === 12 ? 0 : val;

    if (!isTimeDisabled(newHours, minutes)) {
      onTimeChange(newHours, minutes);
    }
  };

  const onMinutesChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const val = parseInt(e.target.value, 10);
    if (isNaN(val)) return;

    if (!isTimeDisabled(hours, val)) {
      onTimeChange(hours, val);
    }
  };

  return (
    <div
      className={`tw-relative ${
        isFlat
          ? "tw-bg-transparent"
          : "tw-rounded-lg tw-bg-iron-800/60 tw-py-4 tw-shadow-md tw-ring-1 tw-ring-iron-700/50"
      } ${disabled ? "tw-opacity-60" : ""}`}
    >
      <div className={isFlat ? "tw-px-0" : "tw-px-5"}>
        <div className="tw-mb-5 tw-flex tw-items-center">
          <div className="tw-flex tw-flex-1 tw-items-center tw-space-x-2">
            <div className="tw-relative tw-w-20">
              <label className="tw-sr-only" htmlFor={hoursInputId}>
                {t(locale, "dateControls.timePicker.hoursLabel")}
              </label>
              <input
                type="number"
                min="1"
                max="12"
                value={displayHours}
                onChange={onHoursChange}
                disabled={disabled}
                id={hoursInputId}
                aria-describedby={minTimeDescriptionId}
                className={`tw-h-10 tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-p-2 tw-ring-1 tw-ring-iron-700/30 tw-transition-all tw-duration-300 [&::-webkit-inner-spin-button]:tw-appearance-none [&::-webkit-outer-spin-button]:tw-appearance-none [appearance:textfield] ${
                  disabled
                    ? "tw-cursor-not-allowed tw-text-iron-500"
                    : "tw-text-white focus:tw-outline-none focus:tw-ring-primary-400"
                }`}
                placeholder="HH"
              />
            </div>
            <span className="tw-font-bold tw-text-iron-50">:</span>
            <div className="tw-relative tw-w-20">
              <label className="tw-sr-only" htmlFor={minutesInputId}>
                {t(locale, "dateControls.timePicker.minutesLabel")}
              </label>
              <input
                type="number"
                min="0"
                max="59"
                value={minutes}
                onChange={onMinutesChange}
                disabled={disabled}
                id={minutesInputId}
                aria-describedby={minTimeDescriptionId}
                className={`tw-h-10 tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-p-2 tw-ring-1 tw-ring-iron-700/30 tw-transition-all tw-duration-300 [&::-webkit-inner-spin-button]:tw-appearance-none [&::-webkit-outer-spin-button]:tw-appearance-none [appearance:textfield] ${
                  disabled
                    ? "tw-cursor-not-allowed tw-text-iron-500"
                    : "tw-text-white focus:tw-outline-none focus:tw-ring-primary-400"
                }`}
                placeholder="MM"
              />
            </div>
            <button
              type="button"
              onClick={toggleAmPm}
              disabled={disabled}
              aria-label={
                dayPeriod && !periodLabel.includes(dayPeriod)
                  ? `${dayPeriod} · ${periodLabel}`
                  : periodLabel
              }
              aria-describedby={periodId}
              className={`tw-h-10 tw-w-20 tw-rounded-lg tw-border-0 tw-px-3 tw-py-2 tw-transition-all tw-duration-200 ${
                disabled
                  ? "tw-cursor-not-allowed tw-bg-iron-800 tw-text-iron-500"
                  : "tw-bg-iron-800 tw-text-white tw-shadow-md hover:tw-translate-y-[-1px] hover:tw-bg-iron-700 hover:tw-shadow-lg"
              }`}
            >
              <span id={periodId}>{dayPeriod}</span>
            </button>
          </div>
        </div>

        {minTimeDescription ? (
          <p id={minTimeDescriptionId} className="tw-sr-only">
            {minTimeDescription}
          </p>
        ) : null}

        <div className="tw-grid tw-grid-cols-3 tw-gap-1.5">
          {TIME_OPTIONS.map((option) => {
            const formatter = option.minutes === 0 ? hourFormat : timeFormat;
            const optionDisabled =
              disabled || isTimeDisabled(option.hours, option.minutes);
            const isSelected =
              !disabled && hours === option.hours && minutes === option.minutes;
            let optionStateClassName =
              "tw-bg-iron-800 tw-text-iron-50 tw-shadow-sm hover:tw-translate-y-[-1px] hover:tw-bg-iron-700 hover:tw-shadow-md";

            if (isSelected) {
              optionStateClassName = isFlat
                ? "tw-bg-primary-500 tw-font-semibold tw-text-white hover:tw-bg-primary-500"
                : "tw-bg-primary-500 tw-text-white tw-ring-2 tw-ring-primary-400/30 hover:tw-bg-primary-600";
            } else if (optionDisabled) {
              optionStateClassName =
                "tw-cursor-not-allowed tw-bg-iron-800 tw-text-iron-600 tw-opacity-50";
            }

            return (
              <button
                key={option.hours}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  !optionDisabled && onTimeChange(option.hours, option.minutes)
                }
                disabled={optionDisabled}
                className={`tw-rounded-lg tw-border-0 tw-p-1.5 tw-text-xs tw-transition-all tw-duration-200 sm:tw-text-sm ${optionStateClassName}`}
              >
                {formatter.format(clockTime(option.hours, option.minutes))}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
