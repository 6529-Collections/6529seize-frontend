import { weekdayDate } from "@/lib/identity-page/weekdayDate";

describe("weekdayDate", () => {
  it("writes a day with its weekday, with or without the year", () => {
    const DAY_MS = 86_400_000;
    expect(weekdayDate("en-US", 20_777 * DAY_MS)).toBe("Fri 20 Nov 2026");
    expect(weekdayDate("en-US", 20_788 * DAY_MS)).toBe("Tue 1 Dec 2026");
    expect(weekdayDate("en-US", 20_797 * DAY_MS, false)).toBe("Thu 10 Dec");
  });

  it("keeps the UTC day late in the day", () => {
    expect(weekdayDate("en-US", Date.UTC(2026, 10, 30, 23, 59))).toBe(
      "Mon 30 Nov 2026"
    );
  });
});
