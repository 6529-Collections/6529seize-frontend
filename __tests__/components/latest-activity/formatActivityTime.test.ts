import { formatActivityTime } from "@/components/latest-activity/formatActivityTime";

const now = Date.UTC(2026, 11, 20, 12);
const hour = 3_600_000;

describe.each(["en-US", "en-GB"] as const)(
  "transaction ages in %s",
  (locale) => {
    const age = (elapsed: number) =>
      formatActivityTime(locale, now - elapsed, "transaction", now);

    it("groups long ages in the selected English locale on a German device", () => {
      const localized = jest
        .spyOn(Number.prototype, "toLocaleString")
        .mockImplementation(function (this: number, language, options) {
          return new Intl.NumberFormat(language ?? "de-DE", options).format(
            this
          );
        });
      try {
        expect(age(1_000 * 24 * hour)).toBe("1,000 days ago");
      } finally {
        localized.mockRestore();
      }
    });

    it("inflects the rounded second without changing age cutoffs or short hours", () => {
      expect(age(0)).toBe("0 seconds ago");
      expect(age(1_000)).toBe("1 second ago");
      expect(age(1_500)).toBe("2 seconds ago");
      expect(age(60_000)).toBe("1 minute ago");
      expect(age(hour + 15 * 60_000)).toBe("1 hr 15 mins ago");
      expect(age(24 * hour)).toBe("24 hours ago");
      expect(age(36 * hour)).toBe("2 days ago");
    });
  }
);
