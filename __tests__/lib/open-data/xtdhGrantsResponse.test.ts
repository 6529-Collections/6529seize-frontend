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

const at = (iso: string) => new Date(iso);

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

const NOT_YET =
  "The first xTDH grants file comes out on 11 December 2026, after 01:30 UTC.";
const NO_SUCH_DAY =
  "xTDH grants files cover 11 to 14 December 2026, one file a day.";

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

describe("the fixed link", () => {
  it.each([
    ["10 December", "2026-12-10T23:00:00.000Z"],
    ["11 December, before the dump", "2026-12-11T00:30:00.000Z"],
    ["11 December, 01:29", "2026-12-11T01:29:59.999Z"],
  ])("is a 404 with a plain message on %s", async (_when, now) => {
    await expectNotFound(xtdhGrantsPathResponse(NEWEST, at(now)), NOT_YET);
  });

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
  ])("redirects on %s to the newest file", (_when, now, day) => {
    expectRedirect(xtdhGrantsPathResponse(NEWEST, at(now)), day);
  });
});

describe("a day's link", () => {
  it.each(["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"])(
    "redirects to %s's file from 01:30 UTC that day",
    (day) => {
      expectRedirect(
        xtdhGrantsPathResponse(
          dayPath(`${day}.csv`),
          at(`${day}T01:30:00.000Z`)
        ),
        day
      );
      expectRedirect(
        xtdhGrantsPathResponse(
          dayPath(`${day}.csv`),
          at("2026-12-20T12:00:00.000Z")
        ),
        day
      );
    }
  );

  it.each([
    ["11", "2026-12-11", "2026-12-11T01:29:00.000Z"],
    ["12", "2026-12-12", "2026-12-12T01:29:00.000Z"],
    ["14", "2026-12-14", "2026-12-11T12:00:00.000Z"],
  ])(
    "is a 404 for %s December before its file comes out",
    async (date, day, now) => {
      await expectNotFound(
        xtdhGrantsPathResponse(dayPath(`${day}.csv`), at(now)),
        `The xTDH grants file for ${date} December 2026 comes out that day, after 01:30 UTC.`
      );
    }
  );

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
  ])("is a 404 for a bad day, %j", async (file) => {
    await expectNotFound(
      xtdhGrantsPathResponse(dayPath(file), at("2026-12-20T12:00:00.000Z")),
      NO_SUCH_DAY
    );
  });
});
