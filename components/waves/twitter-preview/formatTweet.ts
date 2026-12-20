import type { TweetPreview } from "@/lib/twitter";
import {
  formatDate,
  formatTime,
  formatInteger,
  formatNumber,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import {
  withDisplayTimeZone,
  withDisplayTimeZoneDate,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

export function formatTweetTimestamp(
  preview: TweetPreview,
  zone: DisplayTimeZone,
  locale: SupportedLocale
): string | undefined {
  if (preview.createdAtIso) {
    const date = new Date(preview.createdAtIso);
    if (!Number.isNaN(date.getTime())) {
      const time = formatTime(
        locale,
        date,
        withDisplayTimeZone(zone, { hour: "numeric", minute: "2-digit" })
      );
      const day = formatDate(
        locale,
        date,
        withDisplayTimeZoneDate(zone, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      );
      return `${time}, ${day}`;
    }
  }

  return preview.createdAtText;
}

export function formatTweetCount(
  value: number,
  locale: SupportedLocale
): string {
  if (value < 1000) {
    return formatInteger(locale, value);
  }
  if (locale !== "en-US" && locale !== "en-GB") {
    return formatNumber(locale, value, {
      notation: "compact",
      maximumFractionDigits: 1,
    });
  }

  const units = [
    { value: 1_000_000_000, suffix: "B" },
    { value: 1_000_000, suffix: "M" },
    { value: 1_000, suffix: "K" },
  ];
  const unit = units.find((candidate) => value >= candidate.value);
  if (!unit) {
    return formatInteger(locale, value);
  }

  const floored = Math.floor((value / unit.value) * 10) / 10;
  return `${
    Number.isInteger(floored) ? floored.toFixed(0) : floored.toFixed(1)
  }${unit.suffix}`;
}
