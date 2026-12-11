import { dayMonthYear } from "@/lib/identity-page/dayMonthYear";

describe("dayMonthYear", () => {
  it("writes a UTC day as day, short month and year", () => {
    expect(dayMonthYear("en-US", Date.UTC(2026, 10, 30, 9, 12, 40))).toBe(
      "30 Nov 2026"
    );
    expect(dayMonthYear("en-US", Date.UTC(2026, 9, 19))).toBe("19 Oct 2026");
  });

  it("keeps the UTC day late in the day", () => {
    expect(dayMonthYear("en-US", Date.UTC(2026, 10, 30, 23, 59))).toBe(
      "30 Nov 2026"
    );
  });
});
