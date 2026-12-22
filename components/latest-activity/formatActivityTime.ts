import { getDateDisplay, getTimeAgo, getTimeAgoShort } from "@/helpers/Helpers";
import { formatRelativeTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

type ActivitySurface = "member" | "profile" | "transaction";

// Preserve the existing English display formats, including compact member
// timestamps and transaction ages with both hours and minutes.
export function formatActivityTime(
  locale: SupportedLocale,
  timestamp: number,
  surface: ActivitySurface,
  now = Date.now()
): string {
  if (!Number.isFinite(timestamp)) return "-";
  if (locale === "en-US" || locale === "en-GB") {
    if (surface === "transaction") {
      return getDateDisplay(new Date(timestamp), locale, now);
    }
    if (surface === "member")
      return `${getTimeAgoShort(timestamp, now, true)} ago`;
    return getTimeAgo(timestamp);
  }

  const elapsed = timestamp - now;
  const options = surface === "member" ? { style: "narrow" as const } : {};
  for (const [unit, duration] of [
    ["day", 86_400_000],
    ["hour", 3_600_000],
    ["minute", 60_000],
    ["second", 1000],
  ] as const) {
    if (Math.abs(elapsed) >= duration) {
      return formatRelativeTime(
        locale,
        Math.trunc(elapsed / duration),
        unit,
        options
      );
    }
  }
  return formatRelativeTime(locale, 0, "second", {
    ...options,
    numeric: "auto",
  });
}
