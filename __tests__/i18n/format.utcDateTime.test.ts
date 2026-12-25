import { formatUtcDateTime } from "@/i18n/format";
import {
  EXTREME_TIME_ZONES,
  TEST_TIME_ZONES,
  withHostTimeZone,
} from "../utils/timeZoneHarness";

describe("formatUtcDateTime", () => {
  it.each([...TEST_TIME_ZONES, ...EXTREME_TIME_ZONES])(
    "writes the date and time in UTC, and says so, in a browser in %s",
    (zone) => {
      withHostTimeZone(zone, () => {
        expect(formatUtcDateTime("en-US", Date.UTC(2026, 11, 9, 12))).toBe(
          "Dec 9, 2026, 12:00 PM UTC"
        );
        // East of UTC, 23:30 UTC is already the next day; west of it,
        // 00:30 UTC is still the day before.
        expect(formatUtcDateTime("en-US", Date.UTC(2026, 11, 14, 23, 30))).toBe(
          "Dec 14, 2026, 11:30 PM UTC"
        );
        expect(formatUtcDateTime("en-US", Date.UTC(2026, 11, 15, 0, 30))).toBe(
          "Dec 15, 2026, 12:30 AM UTC"
        );
        expect(formatUtcDateTime("en-GB", Date.UTC(2026, 11, 9, 12))).toBe(
          "9 Dec 2026, 12:00 UTC"
        );
      });
    }
  );

  it("writes a dash for a value that isn't a time", () => {
    expect(formatUtcDateTime("en-US", Number.NaN)).toBe("-");
    expect(formatUtcDateTime("en-US", null)).toBe("-");
  });
});
