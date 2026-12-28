import {
  getDateTimeFormatter,
  getNumberFormatter,
} from "@/lib/intl/cachedFormatters";
import { formatDate, formatNumber } from "@/i18n/format";

import { TEST_TIME_ZONES, withHostTimeZone } from "../../utils/timeZoneHarness";

afterEach(() => {
  jest.restoreAllMocks();
});

it("reuses a formatter for the same locale and options", () => {
  const first = getNumberFormatter("en-US", { maximumFractionDigits: 0 });

  expect(getNumberFormatter("en-US", { maximumFractionDigits: 0 })).toBe(first);
  expect(getNumberFormatter("de-DE", { maximumFractionDigits: 0 })).not.toBe(
    first
  );
  expect(getNumberFormatter("en-US", { maximumFractionDigits: 1 })).not.toBe(
    first
  );
});

it("tells Intl.Locale objects apart", () => {
  const english = getNumberFormatter(new Intl.Locale("en-US"));
  const german = getNumberFormatter(new Intl.Locale("de-DE"));

  expect(english.format(1234.5)).toBe("1,234.5");
  expect(german.format(1234.5)).toBe("1.234,5");
});

it("formats the same text as a new formatter", () => {
  const options = { style: "percent", maximumFractionDigits: 1 } as const;

  for (const value of [0.123, 0.5, 0.123]) {
    expect(formatNumber("en-US", value, options)).toBe(
      new Intl.NumberFormat("en-US", options).format(value)
    );
  }
});

it("does not reuse a device-zone formatter after the zone changes", () => {
  const instant = "2026-01-01T06:00:00.000Z";
  const format = () =>
    formatDate("en-US", instant, { day: "numeric", hour: "numeric" });

  const inEachZone = [...TEST_TIME_ZONES, ...TEST_TIME_ZONES].map((zone) =>
    withHostTimeZone(zone, format)
  );

  const expected = ["1, 6 AM", "31, 10 PM", "1, 7 PM"];
  expect(inEachZone).toEqual([...expected, ...expected]);
});

it("makes a new device-zone formatter when the clock offset changes", () => {
  const before = getDateTimeFormatter("en-US", { hour: "numeric" });
  const utc = getDateTimeFormatter("en-US", {
    hour: "numeric",
    timeZone: "UTC",
  });

  jest.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-780);

  expect(getDateTimeFormatter("en-US", { hour: "numeric" })).not.toBe(before);
  expect(
    getDateTimeFormatter("en-US", { hour: "numeric", timeZone: "UTC" })
  ).toBe(utc);
});

it("throws for an unknown zone every time", () => {
  const create = () =>
    getDateTimeFormatter("en-US", { timeZone: "Nowhere/Land" });

  expect(create).toThrow(RangeError);
  expect(create).toThrow(RangeError);
});
