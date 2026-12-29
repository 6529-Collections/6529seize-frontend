import React from "react";
import type { TimeLeft } from "@/helpers/waves/time.utils";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import { TimeUnitDisplay } from "./TimeUnitDisplay";

interface CompactTimeCountdownProps {
  readonly timeLeft?: TimeLeft | null | undefined;
  readonly locale: SupportedLocale;
  readonly descriptionId?: string | undefined;
}

type CountdownUnit = "day" | "hour" | "minute" | "second";

const UNIT_MESSAGE_KEYS: Record<
  CountdownUnit,
  Readonly<{ one: MessageKey; few: MessageKey; other: MessageKey }>
> = {
  day: {
    one: "waves.leaderboard.timeline.unit.day.one",
    few: "dateCountdown.days.few",
    other: "waves.leaderboard.timeline.unit.day.other",
  },
  hour: {
    one: "waves.leaderboard.timeline.unit.hour.one",
    few: "dateCountdown.hours.few",
    other: "waves.leaderboard.timeline.unit.hour.other",
  },
  minute: {
    one: "waves.leaderboard.timeline.unit.minute.one",
    few: "dateCountdown.minutes.few",
    other: "waves.leaderboard.timeline.unit.minute.other",
  },
  second: {
    one: "waves.leaderboard.timeline.unit.second.one",
    few: "dateCountdown.seconds.few",
    other: "waves.leaderboard.timeline.unit.second.other",
  },
};

const formatAccessibleUnit = (
  locale: SupportedLocale,
  pluralRules: Intl.PluralRules,
  value: number,
  unit: CountdownUnit
): string => {
  const category = pluralRules.select(value);
  const plurality =
    category === "one" || category === "few" ? category : "other";
  return t(locale, UNIT_MESSAGE_KEYS[unit][plurality], {
    count: formatInteger(locale, value),
  });
};

/**
 * Displays a compact inline countdown for upcoming decisions.
 */
export const CompactTimeCountdown: React.FC<CompactTimeCountdownProps> = ({
  timeLeft,
  locale,
  descriptionId,
}) => {
  const days = timeLeft?.days ?? 0;
  const hours = timeLeft?.hours ?? 0;
  const minutes = timeLeft?.minutes ?? 0;
  const seconds = timeLeft?.seconds ?? 0;
  const pluralRules = new Intl.PluralRules(locale);
  const accessibleCountdown = [
    days > 0 ? formatAccessibleUnit(locale, pluralRules, days, "day") : null,
    formatAccessibleUnit(locale, pluralRules, hours, "hour"),
    formatAccessibleUnit(locale, pluralRules, minutes, "minute"),
    formatAccessibleUnit(locale, pluralRules, seconds, "second"),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <span className="tw-inline-flex tw-flex-shrink-0 tw-items-baseline tw-gap-1 tw-text-xs tw-leading-none">
      <span id={descriptionId} className="tw-sr-only">
        {t(locale, "waves.leaderboard.timeline.nextWinnerIn", {
          countdown: accessibleCountdown,
        })}
      </span>
      <span
        className="tw-hidden tw-whitespace-nowrap tw-font-medium tw-text-iron-500 @[20rem]/timeline:tw-inline"
        aria-hidden="true"
      >
        {t(locale, "waves.leaderboard.timeline.nextWinner")}
      </span>
      <span
        className="tw-flex tw-items-baseline tw-gap-x-0.5 tw-font-medium tw-text-iron-300"
        aria-hidden="true"
      >
        {days > 0 && (
          <TimeUnitDisplay
            value={formatInteger(locale, days)}
            label={t(locale, "waves.resultsPanel.countdown.day")}
          />
        )}
        <TimeUnitDisplay
          value={formatInteger(locale, hours)}
          label={t(locale, "waves.resultsPanel.countdown.hour")}
        />
        <TimeUnitDisplay
          value={formatInteger(locale, minutes)}
          label={t(locale, "waves.resultsPanel.countdown.minute")}
        />
        <TimeUnitDisplay
          value={formatInteger(locale, seconds)}
          label={t(locale, "waves.resultsPanel.countdown.second")}
        />
      </span>
    </span>
  );
};
