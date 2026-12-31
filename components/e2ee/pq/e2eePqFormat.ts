import { formatRelativeTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee";
import "@/i18n/namespaces/e2ee-pq";
import type { DisplayTimeZone } from "@/lib/display-time-zone/displayTimeZone";
import type { E2eePqPendingDevice, E2eePqState } from "@/lib/e2ee/types";
import { formatE2eeDateTime } from "../e2eeFormat";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const PLATFORM_KEYS: Record<E2eePqPendingDevice["platform"], MessageKey> = {
  web: "e2ee.devices.platform.web",
  desktop: "e2ee.devices.platform.desktop",
  phone: "e2ee.devices.platform.phone",
};

export const formatPqPlatform = (
  locale: SupportedLocale,
  platform: E2eePqPendingDevice["platform"]
): string => t(locale, PLATFORM_KEYS[platform]);

/** "now", "5 minutes ago", "3 hours ago", "2 days ago" (`now` rounded to the minute). */
function formatPqAge(
  locale: SupportedLocale,
  createdAt: number,
  now: number
): string {
  const age = Math.max(0, now - createdAt);
  if (age < MINUTE_MS) {
    return formatRelativeTime(locale, 0, "second", { numeric: "auto" });
  }
  if (age < HOUR_MS) {
    return formatRelativeTime(locale, -Math.floor(age / MINUTE_MS), "minute");
  }
  if (age < DAY_MS) {
    return formatRelativeTime(locale, -Math.floor(age / HOUR_MS), "hour");
  }
  return formatRelativeTime(locale, -Math.floor(age / DAY_MS), "day");
}

/** "A new device wants to join your chats: Chrome on Windows, Browser, 5 minutes ago". */
export function formatPqPendingTitle(
  locale: SupportedLocale,
  device: E2eePqPendingDevice,
  now: number
): string {
  return t(locale, "e2ee.pq.pending.title", {
    label: device.label,
    platform: formatPqPlatform(locale, device.platform),
    time: formatPqAge(locale, device.createdAt, now),
  });
}

/**
 * "From 15 Feb 2027, 01:00, until you turn this on, …" once the server
 * names a cutoff; "Since …" after it.
 */
export function formatPqCutoff(
  locale: SupportedLocale,
  pq: E2eePqState,
  now: number,
  zone: DisplayTimeZone
): string | null {
  if (pq.cutoffAt === null) {
    return null;
  }
  return t(
    locale,
    now >= pq.cutoffAt ? "e2ee.pq.cutoffPassed" : "e2ee.pq.cutoff",
    {
      date: formatE2eeDateTime(locale, pq.cutoffAt, zone),
    }
  );
}
