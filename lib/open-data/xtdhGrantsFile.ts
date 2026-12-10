/*
 * xTDH ends on 14 December 2026. From 11 to 14 December, the daily dump
 * publishes a dated CSV of every xTDH grant on the media host. These links
 * give the files fixed 6529.io addresses: one link for each day, and one
 * that always leads to the newest file.
 *
 * The dump runs at 01:00 UTC, so a day's file is linked from 01:30 UTC.
 * Before that, its link answers 404 with a plain message. The clock is an
 * argument, so the tests can set it.
 *
 * proxy.ts answers these links before any route, so they add no app route.
 * It calls isXtdhGrantsPath on every request, so that check is only string
 * compares.
 */

export const XTDH_GRANTS_FILE_DAYS = [
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
] as const;

type XtdhGrantsFileDay = (typeof XTDH_GRANTS_FILE_DAYS)[number];

export const XTDH_GRANTS_NEWEST_PATH = "/open-data/xtdh-grants.csv";
const DAY_PATH_PREFIX = "/open-data/xtdh-grants/";

const FILE_URL_PREFIX =
  "https://d3lqz0a4bldqgf.cloudfront.net/db-dumps/production/xtdh-grants-";
const LINKED_AFTER_MS = 90 * 60 * 1000;

export function xtdhGrantsDayPath(day: XtdhGrantsFileDay): string {
  return `${DAY_PATH_PREFIX}${day}.csv`;
}

/** True for the fixed link and for any path under the day links' folder. */
export function isXtdhGrantsPath(pathname: string): boolean {
  return (
    pathname === XTDH_GRANTS_NEWEST_PATH || pathname.startsWith(DAY_PATH_PREFIX)
  );
}

function fileUrl(day: XtdhGrantsFileDay): string {
  return `${FILE_URL_PREFIX}${day}.csv`;
}

// "2026-12-11" reads as "11 December". Every file day is in December 2026.
export function xtdhGrantsDayLabel(day: XtdhGrantsFileDay): string {
  return `${Number(day.slice(8))} December`;
}

// The UTC day whose file is due by now. ISO days compare as text.
function linkedThrough(now: Date): string {
  return new Date(now.getTime() - LINKED_AFTER_MS).toISOString().slice(0, 10);
}

// The newest day whose file is linked at `now`, or null before the first.
function newestXtdhGrantsDay(now: Date): XtdhGrantsFileDay | null {
  const through = linkedThrough(now);
  return XTDH_GRANTS_FILE_DAYS.findLast((day) => day <= through) ?? null;
}

function redirectTo(day: XtdhGrantsFileDay): Response {
  return new Response(null, {
    status: 307,
    headers: {
      "Cache-Control": "no-store",
      Location: fileUrl(day),
    },
  });
}

function notFound(message: string): Response {
  return new Response(`${message}\n`, {
    status: 404,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

// The fixed link: a redirect to the newest file, or 404 before the first.
function newestResponse(now: Date): Response {
  const day = newestXtdhGrantsDay(now);
  if (day === null) {
    return notFound(
      "The first xTDH grants file comes out on 11 December 2026, after 01:30 UTC."
    );
  }
  return redirectTo(day);
}

// A day's link: `file` is the rest of the path, as in "2026-12-11.csv".
function dayResponse(file: string, now: Date): Response {
  const day = XTDH_GRANTS_FILE_DAYS.find((each) => `${each}.csv` === file);
  if (day === undefined) {
    return notFound(
      "xTDH grants files cover 11 to 14 December 2026, one file a day."
    );
  }
  if (day > linkedThrough(now)) {
    return notFound(
      `The xTDH grants file for ${xtdhGrantsDayLabel(day)} 2026 comes out that day, after 01:30 UTC.`
    );
  }
  return redirectTo(day);
}

/** The answer for a path isXtdhGrantsPath accepts, at the time `now`. */
export function xtdhGrantsPathResponse(pathname: string, now: Date): Response {
  return pathname === XTDH_GRANTS_NEWEST_PATH
    ? newestResponse(now)
    : dayResponse(pathname.slice(DAY_PATH_PREFIX.length), now);
}
