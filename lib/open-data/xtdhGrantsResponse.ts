/*
 * proxy.ts answers the xTDH grants file links (see xtdhGrantsFile.ts) before
 * any route, so they add no app route. It calls isXtdhGrantsPath on every
 * request, so that check is only string compares.
 *
 * The daily dump writes a day's file only once that day's xTDH update is
 * done, and it can be late or missing. So a link redirects only to a file
 * that a HEAD request finds on the media host. Otherwise it answers 404
 * with a plain message, never the media host's own error page. A day is
 * checked from 01:30 UTC, half an hour after the dump starts. The clock
 * and the fetch are arguments, so the tests can set them. No answer is
 * cached, because the fixed link moves on each day.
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
const HEAD_TIMEOUT_MS = 2000;
const NEWEST_TIMEOUT_MS = 3000;

/** How a link checks that a file is out. */
export interface XtdhGrantsFileCheck {
  /** Sends the HEAD request: the global fetch unless a test passes one. */
  readonly fetch?: typeof fetch;
  /** The HEAD's time limit in ms. After it, the file counts as missing. */
  readonly timeoutMs?: number;
  /** The fixed link's time limit in ms for all its HEADs together. */
  readonly newestTimeoutMs?: number;
}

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

// The UTC day whose file can be out by now. ISO days compare as text.
function linkedThrough(now: Date): string {
  return new Date(now.getTime() - LINKED_AFTER_MS).toISOString().slice(0, 10);
}

// The media host answers a missing file with 403, as a private bucket does,
// so only a 2xx counts. A redirect isn't followed, so only the file's own
// answer counts. A failure or a timeout counts as missing too. `deadline`,
// when given, also ends the HEAD.
async function fileIsOut(
  day: XtdhGrantsFileDay,
  check: XtdhGrantsFileCheck,
  deadline?: AbortSignal
): Promise<boolean> {
  const fetchFile = check.fetch ?? fetch;
  const timeout = AbortSignal.timeout(check.timeoutMs ?? HEAD_TIMEOUT_MS);
  try {
    const response = await fetchFile(fileUrl(day), {
      method: "HEAD",
      cache: "no-store",
      redirect: "manual",
      signal: deadline ? AbortSignal.any([deadline, timeout]) : timeout,
    });
    return response.ok;
  } catch {
    return false;
  }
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

// The fixed link: a redirect to the newest file that is out, checking the
// linked days from the newest back, or 404 when none is out. The checks
// share one time limit, and the days left when it runs out count as
// missing, so a host that doesn't answer delays the note by 3 s at most.
async function newestResponse(
  now: Date,
  check: XtdhGrantsFileCheck
): Promise<Response> {
  const through = linkedThrough(now);
  const linked = XTDH_GRANTS_FILE_DAYS.filter((day) => day <= through);
  const deadline = AbortSignal.timeout(
    check.newestTimeoutMs ?? NEWEST_TIMEOUT_MS
  );
  for (const day of linked.reverse()) {
    if (deadline.aborted) {
      break;
    }
    if (await fileIsOut(day, check, deadline)) {
      return redirectTo(day);
    }
  }
  return notFound(
    "No xTDH grants file is out yet. From 11 to 14 December 2026, one comes out each day after the xTDH update."
  );
}

// A day's link: `file` is the rest of the path, as in "2026-12-11.csv".
async function dayResponse(
  file: string,
  now: Date,
  check: XtdhGrantsFileCheck
): Promise<Response> {
  const day = XTDH_GRANTS_FILE_DAYS.find((each) => `${each}.csv` === file);
  if (day === undefined) {
    return notFound(
      "xTDH grants files cover 11 to 14 December 2026, one file a day."
    );
  }
  const label = `${xtdhGrantsDayLabel(day)} 2026`;
  if (day > linkedThrough(now)) {
    return notFound(
      `The xTDH grants file for ${label} comes out that day, after the xTDH update.`
    );
  }
  if (await fileIsOut(day, check)) {
    return redirectTo(day);
  }
  return day === now.toISOString().slice(0, 10)
    ? notFound(
        `The xTDH grants file for ${label} isn't out yet. It comes out after that day's xTDH update.`
      )
    : notFound(
        `There is no xTDH grants file for ${label}. The newest file is at ${XTDH_GRANTS_NEWEST_PATH}.`
      );
}

/** The answer for a path isXtdhGrantsPath accepts, at the time `now`. */
export function xtdhGrantsPathResponse(
  pathname: string,
  now: Date,
  check: XtdhGrantsFileCheck = {}
): Promise<Response> {
  return pathname === XTDH_GRANTS_NEWEST_PATH
    ? newestResponse(now, check)
    : dayResponse(
        pathname.slice(XTDH_GRANTS_DAY_PATH_PREFIX.length),
        now,
        check
      );
}
