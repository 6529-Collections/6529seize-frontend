/*
 * proxy.ts answers the xTDH grants file links (see xtdhGrantsFile.ts) before
 * any route, so they add no app route. It calls isXtdhGrantsPath on every
 * request, so that check is only string compares.
 *
 * The dump runs at 01:00 UTC, so a day's file is linked from 01:30 UTC.
 * Before that, its link answers 404 with a plain message. The clock is an
 * argument, so the tests can set it. No answer is cached, because the fixed
 * link moves on each day.
 */
import { PROD_MEDIA_ORIGIN } from "@/lib/media/first-party-media";
import {
  XTDH_GRANTS_DAY_PATH_PREFIX,
  XTDH_GRANTS_FILE_DAYS,
  XTDH_GRANTS_NEWEST_PATH,
  xtdhGrantsDayLabel,
  type XtdhGrantsFileDay,
} from "@/lib/open-data/xtdhGrantsFile";
import { UNCACHEABLE_RESPONSE_HEADERS } from "@/lib/proxy/plainResponses";

const LINKED_AFTER_MS = 90 * 60 * 1000;

/** True for the fixed link and for any path under the day links' folder. */
export function isXtdhGrantsPath(pathname: string): boolean {
  return (
    pathname === XTDH_GRANTS_NEWEST_PATH ||
    pathname.startsWith(XTDH_GRANTS_DAY_PATH_PREFIX)
  );
}

// The production files, on staging too.
function fileUrl(day: XtdhGrantsFileDay): string {
  return `${PROD_MEDIA_ORIGIN}/db-dumps/production/xtdh-grants-${day}.csv`;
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
      ...UNCACHEABLE_RESPONSE_HEADERS,
      Location: fileUrl(day),
    },
  });
}

function notFound(message: string): Response {
  return new Response(`${message}\n`, {
    status: 404,
    headers: {
      ...UNCACHEABLE_RESPONSE_HEADERS,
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
    : dayResponse(pathname.slice(XTDH_GRANTS_DAY_PATH_PREFIX.length), now);
}
