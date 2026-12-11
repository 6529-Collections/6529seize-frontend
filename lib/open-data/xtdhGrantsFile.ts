/*
 * xTDH ends on 14 December 2026. From 11 to 14 December, the daily dump
 * publishes a dated CSV of every xTDH grant on the media host. These links
 * give the files fixed 6529.io addresses: one link for each day, and one
 * that always leads to the newest file.
 *
 * This module holds the days and paths that the /open-data card shows.
 * xtdhGrantsResponse.ts answers the links in proxy.ts, so the card doesn't
 * load the proxy's imports.
 */

export const XTDH_GRANTS_FILE_DAYS = [
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
] as const;

export type XtdhGrantsFileDay = (typeof XTDH_GRANTS_FILE_DAYS)[number];

export const XTDH_GRANTS_NEWEST_PATH = "/open-data/xtdh-grants.csv";
export const XTDH_GRANTS_DAY_PATH_PREFIX = "/open-data/xtdh-grants/";

export function xtdhGrantsDayPath(day: XtdhGrantsFileDay): string {
  return `${XTDH_GRANTS_DAY_PATH_PREFIX}${day}.csv`;
}

// "2026-12-11" reads as "11 December". Every file day is in December 2026.
export function xtdhGrantsDayLabel(day: XtdhGrantsFileDay): string {
  return `${Number(day.slice(8))} December`;
}
