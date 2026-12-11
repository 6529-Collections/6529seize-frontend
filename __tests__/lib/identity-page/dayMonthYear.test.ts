import { weekdayDate } from "@/lib/identity-page/dayMonthYear";

describe("weekdayDate", () => {
  it("writes a day with its weekday, with or without the year", () => {
    const DAY_MS = 86_400_000;
    expect(weekdayDate("en-US", 20_758 * DAY_MS)).toBe("Sun 1 Nov 2026");
    expect(weekdayDate("en-US", 20_769 * DAY_MS)).toBe("Thu 12 Nov 2026");
    expect(weekdayDate("en-US", 20_797 * DAY_MS, false)).toBe("Thu 10 Dec");
  });

  it("keeps the UTC day late in the day", () => {
    expect(weekdayDate("en-US", Date.UTC(2026, 10, 30, 23, 59))).toBe(
      "Mon 30 Nov 2026"
    );
  });
});
