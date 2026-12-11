import { dayMonthYear, weekdayDate } from "@/lib/identity-page/dayMonthYear";

describe("dayMonthYear", () => {
  it("writes a UTC day as day, short month and year", () => {
    expect(dayMonthYear("en-US", Date.UTC(2026, 10, 30, 9, 12, 40))).toBe(
      "30 Nov 2026"
    );
    expect(dayMonthYear("en-US", Date.UTC(2026, 9, 19))).toBe("19 Oct 2026");
  });

  it("writes a day with its weekday, with or without the year", () => {
    const DAY_MS = 86_400_000;
    expect(weekdayDate("en-US", 20_758 * DAY_MS)).toBe("Sun 1 Nov 2026");
    expect(weekdayDate("en-US", 20_769 * DAY_MS)).toBe("Thu 12 Nov 2026");
    expect(weekdayDate("en-US", 20_797 * DAY_MS, false)).toBe("Thu 10 Dec");
  });

  it("keeps the UTC day late in the day", () => {
    expect(dayMonthYear("en-US", Date.UTC(2026, 10, 30, 23, 59))).toBe(
      "30 Nov 2026"
    );
  });
});
