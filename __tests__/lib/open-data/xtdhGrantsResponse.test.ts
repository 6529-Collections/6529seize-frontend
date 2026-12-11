/**
 * @jest-environment node
 */
import {
  isXtdhGrantsPath,
  xtdhGrantsPathResponse,
} from "@/lib/open-data/xtdhGrantsResponse";

const FILE_URL =
  "https://d3lqz0a4bldqgf.cloudfront.net/db-dumps/production/xtdh-grants-";
const NEWEST = "/open-data/xtdh-grants.csv";
const dayPath = (file: string) => `/open-data/xtdh-grants/${file}`;
const NO_STORE = "private, no-cache, no-store, max-age=0, must-revalidate";
const ALL_DAYS = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"];

const at = (iso: string) => new Date(iso);

/** How the media host answers a HEAD for a day's file. */
type Answer = number | "fails" | "hangs";

/**
 * A fetch that answers a HEAD for each day's file as `answers` says, and
 * 403 for any other day, as the media host answers a missing file.
 */
function mediaHost(answers: Readonly<Record<string, Answer>> = {}) {
  return jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const day = String(input).slice(FILE_URL.length, -".csv".length);
    const answer = answers[day] ?? 403;
    if (answer === "fails") {
      throw new TypeError("fetch failed");
    }
    if (answer === "hangs") {
      // As fetch does: it fails at once on a signal that has already ended.
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (signal?.aborted) {
          reject(signal.reason);
          return;
        }
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    }
    return new Response(null, { status: answer });
  });
}

/** A media host where the given days' files are out. */
const filesOut = (...days: string[]) =>
  mediaHost(Object.fromEntries(days.map((day) => [day, 200])));

/** The days whose files were checked, in order. */
const checkedDays = (host: ReturnType<typeof mediaHost>) =>
  host.mock.calls.map(([input]) =>
    String(input).slice(FILE_URL.length, -".csv".length)
  );

function respond(
  path: string,
  now: string,
  host: ReturnType<typeof mediaHost>,
  timeoutMs?: number,
  newestTimeoutMs?: number
) {
  return xtdhGrantsPathResponse(path, at(now), {
    fetch: host,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    ...(newestTimeoutMs === undefined ? {} : { newestTimeoutMs }),
  });
}

function expectRedirect(response: Response, day: string) {
  expect(response.status).toBe(307);
  expect(response.headers.get("Location")).toBe(`${FILE_URL}${day}.csv`);
  expect(response.headers.get("Cache-Control")).toBe(NO_STORE);
}

async function expectNotFound(response: Response, message: string) {
  expect(response.status).toBe(404);
  expect(response.headers.get("Location")).toBeNull();
  expect(response.headers.get("Cache-Control")).toBe(NO_STORE);
  expect(response.headers.get("Content-Type")).toBe(
    "text/plain; charset=utf-8"
  );
  expect(await response.text()).toBe(`${message}\n`);
}

const NONE_OUT =
  "No xTDH grants file is out yet. From 11 to 14 December 2026, one comes out each day after the xTDH update.";
const NO_SUCH_DAY =
  "xTDH grants files cover 11 to 14 December 2026, one file a day.";
const notOutYet = (date: string) =>
  `The xTDH grants file for ${date} December 2026 isn't out yet. It comes out after that day's xTDH update.`;
const noFile = (date: string) =>
  `There is no xTDH grants file for ${date} December 2026. The newest file is at /open-data/xtdh-grants.csv.`;

describe("isXtdhGrantsPath", () => {
  it.each([NEWEST, dayPath("2026-12-11.csv"), dayPath("x"), dayPath("")])(
    "accepts %s",
    (path) => {
      expect(isXtdhGrantsPath(path)).toBe(true);
    }
  );

  it.each([
    "/",
    "/open-data",
    "/open-data/team",
    "/open-data/xtdh-grants",
    "/open-data/xtdh-grants.csv/",
    "/open-data/xtdh-grants.CSV",
    "/open-data/xtdh-grants.csv.bak",
    "/Open-Data/xtdh-grants.csv",
    "/open-data/xtdh-grantsx/2026-12-11.csv",
    "/waves/open-data/xtdh-grants.csv",
  ])("leaves %s to the rest of the site", (path) => {
    expect(isXtdhGrantsPath(path)).toBe(false);
  });
});

describe("the check on the media host", () => {
  it("sends one uncached HEAD for the file, with a timeout, following no redirect", async () => {
    const host = filesOut("2026-12-12");
    expectRedirect(
      await respond(
        dayPath("2026-12-12.csv"),
        "2026-12-13T09:00:00.000Z",
        host
      ),
      "2026-12-12"
    );
    expect(host).toHaveBeenCalledTimes(1);
    const [url, init] = host.mock.calls[0] ?? [];
    expect(url).toBe(`${FILE_URL}2026-12-12.csv`);
    expect(init).toMatchObject({
      method: "HEAD",
      cache: "no-store",
      redirect: "manual",
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ["a 403, the host's answer for a missing file", 403],
    ["a redirect, which it doesn't follow", 302],
    ["a 404", 404],
    ["a 500", 500],
    ["a failed request", "fails"],
    ["no answer within the timeout", "hangs"],
  ] as const)("counts %s as no file", async (_what, answer) => {
    const host = mediaHost({ "2026-12-12": answer });
    await expectNotFound(
      await respond(
        dayPath("2026-12-12.csv"),
        "2026-12-12T09:00:00.000Z",
        host,
        10
      ),
      notOutYet("12")
    );
    expect(checkedDays(host)).toEqual(["2026-12-12"]);
  });
});

describe("the fixed link", () => {
  it.each([
    ["10 December", "2026-12-10T23:00:00.000Z"],
    ["11 December, before the dump", "2026-12-11T00:30:00.000Z"],
    ["11 December, 01:29", "2026-12-11T01:29:59.999Z"],
  ])(
    "is a 404 with a plain message on %s, checking nothing",
    async (_when, now) => {
      const host = filesOut(...ALL_DAYS);
      await expectNotFound(await respond(NEWEST, now, host), NONE_OUT);
      expect(host).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["11 December, 01:30", "2026-12-11T01:30:00.000Z", "2026-12-11"],
    ["11 December, 01:31", "2026-12-11T01:31:00.000Z", "2026-12-11"],
    ["12 December, before its file", "2026-12-12T00:30:00.000Z", "2026-12-11"],
    ["12 December, 01:31", "2026-12-12T01:31:00.000Z", "2026-12-12"],
    ["14 December, 01:29", "2026-12-14T01:29:00.000Z", "2026-12-13"],
    ["14 December, 01:31", "2026-12-14T01:31:00.000Z", "2026-12-14"],
    ["15 December", "2026-12-15T12:00:00.000Z", "2026-12-14"],
    ["20 December", "2026-12-20T12:00:00.000Z", "2026-12-14"],
    ["a year on", "2027-12-11T12:00:00.000Z", "2026-12-14"],
  ])(
    "redirects on %s to the newest file, checking it alone",
    async (_when, now, day) => {
      const host = filesOut(...ALL_DAYS);
      expectRedirect(await respond(NEWEST, now, host), day);
      expect(checkedDays(host)).toEqual([day]);
    }
  );

  it("falls back to the newest older file that is out", async () => {
    const host = mediaHost({ "2026-12-11": 200, "2026-12-12": "hangs" });
    expectRedirect(
      await respond(NEWEST, "2026-12-13T09:00:00.000Z", host, 10),
      "2026-12-11"
    );
    expect(checkedDays(host)).toEqual([
      "2026-12-13",
      "2026-12-12",
      "2026-12-11",
    ]);
  });

  it("stops checking when its time limit for all the checks runs out", async () => {
    // Each HEAD's own limit is far off, so only the shared limit ends one.
    const host = mediaHost(
      Object.fromEntries(ALL_DAYS.map((day) => [day, "hangs"]))
    );
    await expectNotFound(
      await respond(NEWEST, "2026-12-20T12:00:00.000Z", host, 60_000, 30),
      NONE_OUT
    );
    expect(checkedDays(host)).toEqual(["2026-12-14"]);
  });

  it("is a 404 with a plain message when no file is out, after at most four checks", async () => {
    const host = mediaHost();
    await expectNotFound(
      await respond(NEWEST, "2026-12-20T12:00:00.000Z", host),
      NONE_OUT
    );
    expect(checkedDays(host)).toEqual([
      "2026-12-14",
      "2026-12-13",
      "2026-12-12",
      "2026-12-11",
    ]);
  });
});

describe("a day's link", () => {
  it.each(ALL_DAYS)(
    "redirects to %s's file from 01:30 UTC that day, once it is out",
    async (day) => {
      const host = filesOut(day);
      expectRedirect(
        await respond(dayPath(`${day}.csv`), `${day}T01:30:00.000Z`, host),
        day
      );
      expectRedirect(
        await respond(dayPath(`${day}.csv`), "2026-12-20T12:00:00.000Z", host),
        day
      );
      expect(checkedDays(host)).toEqual([day, day]);
    }
  );

  it.each([
    ["11", "2026-12-11", "2026-12-11T01:29:00.000Z"],
    ["12", "2026-12-12", "2026-12-12T01:29:00.000Z"],
    ["14", "2026-12-14", "2026-12-11T12:00:00.000Z"],
  ])(
    "is a 404 for %s December before its file can be out, checking nothing",
    async (date, day, now) => {
      const host = filesOut(...ALL_DAYS);
      await expectNotFound(
        await respond(dayPath(`${day}.csv`), now, host),
        `The xTDH grants file for ${date} December 2026 comes out that day, after the xTDH update.`
      );
      expect(host).not.toHaveBeenCalled();
    }
  );

  it("is a 404 saying the file isn't out yet, on its own day", async () => {
    const host = filesOut("2026-12-12");
    await expectNotFound(
      await respond(
        dayPath("2026-12-13.csv"),
        "2026-12-13T23:59:00.000Z",
        host
      ),
      notOutYet("13")
    );
  });

  it("is a 404 naming the fixed link, on a later day", async () => {
    const host = filesOut("2026-12-12");
    await expectNotFound(
      await respond(
        dayPath("2026-12-11.csv"),
        "2026-12-14T00:10:00.000Z",
        host
      ),
      noFile("11")
    );
  });

  it.each([
    "2026-12-10.csv",
    "2026-12-15.csv",
    "2026-12-1.csv",
    "2026-12-11",
    "2026-12-11.CSV",
    "2026-12-11.csv.csv",
    "2026-12-11.csv/",
    "2026-12-11/2026-12-11.csv",
    "x.csv",
    "",
  ])("is a 404 for a bad day, %j, checking nothing", async (file) => {
    const host = filesOut(...ALL_DAYS);
    await expectNotFound(
      await respond(dayPath(file), "2026-12-20T12:00:00.000Z", host),
      NO_SUCH_DAY
    );
    expect(host).not.toHaveBeenCalled();
  });
});
