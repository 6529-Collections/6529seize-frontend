import { weekdayDate, weekdayDateNames } from "@/lib/identity-page/weekdayDate";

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

  it("names every weekday and month it writes, and a two-digit day", () => {
    const names = weekdayDateNames("en-US");
    expect(names.weekdays).toEqual([
      "Sun",
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
    ]);
    expect(names.months).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);
    expect(names.day).toBe("28");
  });

  it.each(["en-US", "en-GB", "de-DE", "fr-FR"])(
    "writes each day of a year in %s from those names, in that order",
    (locale) => {
      const names = weekdayDateNames(locale);
      for (let day = 0; day < 366; day++) {
        const ms = Date.UTC(2028, 0, 1 + day);
        const [weekday, date, month, ...rest] = weekdayDate(
          locale,
          ms,
          false
        ).split(" ");
        expect(rest).toEqual([]);
        expect(names.weekdays).toContain(weekday);
        expect(names.months).toContain(month);
        expect(date?.length).toBeLessThanOrEqual(names.day.length);
      }
    }
  );
});
