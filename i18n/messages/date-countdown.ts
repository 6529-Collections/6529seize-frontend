type DateCountdownMessageName =
  | "days.one"
  | "days.few"
  | "days.many"
  | "days.other"
  | "hours.one"
  | "hours.few"
  | "hours.many"
  | "hours.other"
  | "minutes.one"
  | "minutes.few"
  | "minutes.many"
  | "minutes.other"
  | "seconds.one"
  | "seconds.few"
  | "seconds.many"
  | "seconds.other"
  | "timeLeft.seconds"
  | "timeLeft.minutesSeconds"
  | "timeLeft.hoursSeconds"
  | "timeLeft.hoursMinutesSeconds"
  | "timeLeft.daysSeconds"
  | "timeLeft.daysMinutesSeconds"
  | "timeLeft.daysHoursSeconds"
  | "timeLeft.daysHoursMinutesSeconds";

type DateCountdownMessageKey = `dateCountdown.${DateCountdownMessageName}`;
type DateCountdownLocaleIndex = 0 | 1 | 2 | 3 | 4;
type DateCountdownTranslations = readonly [
  enUS: string,
  enGB: string,
  frFR: string,
  esES: string,
  deDE: string,
];

const sameInEveryLocale = (value: string): DateCountdownTranslations => [
  value,
  value,
  value,
  value,
  value,
];

// These five built-in dictionaries share wording for few, many and other.
// The sitewide catalog supplies distinct forms where needed.
const pluralUnits = {
  days: [
    "{count} days",
    "{count} days",
    "{count} jours",
    "{count} días",
    "{count} Tage",
  ],
  hours: [
    "{count} hours",
    "{count} hours",
    "{count} heures",
    "{count} horas",
    "{count} Stunden",
  ],
  minutes: [
    "{count} minutes",
    "{count} minutes",
    "{count} minutes",
    "{count} minutos",
    "{count} Minuten",
  ],
  seconds: [
    "{count} seconds",
    "{count} seconds",
    "{count} secondes",
    "{count} segundos",
    "{count} Sekunden",
  ],
} as const;

// Units are chosen with the locale's plural rules, so every supported locale
// carries its own forms. The time-left sentences list only the units shown;
// minutes and seconds are joined with "and", larger units with commas.
const DATE_COUNTDOWN_MESSAGE_VALUES = {
  "days.one": [
    "{count} day",
    "{count} day",
    "{count} jour",
    "{count} día",
    "{count} Tag",
  ],
  "days.few": pluralUnits.days,
  "days.many": pluralUnits.days,
  "days.other": pluralUnits.days,
  "hours.one": [
    "{count} hour",
    "{count} hour",
    "{count} heure",
    "{count} hora",
    "{count} Stunde",
  ],
  "hours.few": pluralUnits.hours,
  "hours.many": pluralUnits.hours,
  "hours.other": pluralUnits.hours,
  "minutes.one": [
    "{count} minute",
    "{count} minute",
    "{count} minute",
    "{count} minuto",
    "{count} Minute",
  ],
  "minutes.few": pluralUnits.minutes,
  "minutes.many": pluralUnits.minutes,
  "minutes.other": pluralUnits.minutes,
  "seconds.one": [
    "{count} second",
    "{count} second",
    "{count} seconde",
    "{count} segundo",
    "{count} Sekunde",
  ],
  "seconds.few": pluralUnits.seconds,
  "seconds.many": pluralUnits.seconds,
  "seconds.other": pluralUnits.seconds,
  "timeLeft.seconds": sameInEveryLocale("{seconds}"),
  "timeLeft.minutesSeconds": [
    "{minutes} and {seconds}",
    "{minutes} and {seconds}",
    "{minutes} et {seconds}",
    "{minutes} y {seconds}",
    "{minutes} und {seconds}",
  ],
  "timeLeft.hoursSeconds": [
    "{hours}, {seconds}",
    "{hours} and {seconds}",
    "{hours} et {seconds}",
    "{hours} y {seconds}",
    "{hours} und {seconds}",
  ],
  "timeLeft.hoursMinutesSeconds": [
    "{hours}, {minutes} and {seconds}",
    "{hours}, {minutes} and {seconds}",
    "{hours}, {minutes} et {seconds}",
    "{hours}, {minutes} y {seconds}",
    "{hours}, {minutes} und {seconds}",
  ],
  "timeLeft.daysSeconds": [
    "{days}, {seconds}",
    "{days} and {seconds}",
    "{days} et {seconds}",
    "{days} y {seconds}",
    "{days} und {seconds}",
  ],
  "timeLeft.daysMinutesSeconds": [
    "{days}, {minutes} and {seconds}",
    "{days}, {minutes} and {seconds}",
    "{days}, {minutes} et {seconds}",
    "{days}, {minutes} y {seconds}",
    "{days}, {minutes} und {seconds}",
  ],
  "timeLeft.daysHoursSeconds": [
    "{days}, {hours}, {seconds}",
    "{days}, {hours} and {seconds}",
    "{days}, {hours} et {seconds}",
    "{days}, {hours} y {seconds}",
    "{days}, {hours} und {seconds}",
  ],
  "timeLeft.daysHoursMinutesSeconds": [
    "{days}, {hours}, {minutes} and {seconds}",
    "{days}, {hours}, {minutes} and {seconds}",
    "{days}, {hours}, {minutes} et {seconds}",
    "{days}, {hours}, {minutes} y {seconds}",
    "{days}, {hours}, {minutes} und {seconds}",
  ],
} satisfies Record<DateCountdownMessageName, DateCountdownTranslations>;

function buildDateCountdownMessages(
  localeIndex: DateCountdownLocaleIndex
): Record<DateCountdownMessageKey, string> {
  return Object.fromEntries(
    Object.entries(DATE_COUNTDOWN_MESSAGE_VALUES).map(([name, values]) => [
      `dateCountdown.${name}`,
      values[localeIndex],
    ])
  ) as Record<DateCountdownMessageKey, string>;
}

export const EN_US_DATE_COUNTDOWN_MESSAGES = buildDateCountdownMessages(0);
// The UK catalog inherits these unused plural categories from US English.
export const EN_GB_DATE_COUNTDOWN_MESSAGES = Object.fromEntries(
  Object.entries(buildDateCountdownMessages(1)).filter(
    ([key]) => !key.endsWith(".few") && !key.endsWith(".many")
  )
);
export const FR_FR_DATE_COUNTDOWN_MESSAGES = buildDateCountdownMessages(2);
export const ES_ES_DATE_COUNTDOWN_MESSAGES = buildDateCountdownMessages(3);
export const DE_DE_DATE_COUNTDOWN_MESSAGES = buildDateCountdownMessages(4);
