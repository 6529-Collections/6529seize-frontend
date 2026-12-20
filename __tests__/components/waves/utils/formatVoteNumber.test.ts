import {
  formatCompactVote,
  formatVoteNumber,
} from "@/components/waves/utils/formatVoteNumber";
import { MESSAGE_LOCALES } from "@/i18n/locales";

describe("Wave vote numbers", () => {
  it.each(MESSAGE_LOCALES)(
    "uses %s for exact fractional votes and signs",
    (locale) => {
      const amount = 12_345_678.02567;
      const expected = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 5,
        maximumFractionDigits: 5,
      }).format(amount);
      expect(formatVoteNumber(locale, amount)).toBe(expected);
      expect(formatVoteNumber(locale, amount, "exceptZero")).toBe(
        `+${expected}`
      );
      expect(formatVoteNumber(locale, -amount, "exceptZero")).toBe(
        `-${expected}`
      );
      expect(formatVoteNumber(locale, -0, "exceptZero")).toBe("0");
      expect(formatVoteNumber(locale, -0)).toBe("0");
    }
  );

  it("distinguishes a missing score from zero", () => {
    expect(formatVoteNumber("fr-FR", null)).toBe("-");
    expect(formatVoteNumber("fr-FR", Number.NaN)).toBe("-");
    expect(formatVoteNumber("fr-FR", 0)).toBe("0");
  });

  it("preserves the approval thresholds and rounds the magnitude before the sign", () => {
    expect(formatCompactVote("de-DE", 999.125)).toBe("999,125");
    expect(formatCompactVote("de-DE", 1_000)).toBe("1K");
    expect(formatCompactVote("de-DE", -1_250)).toBe("-1,3K");
    expect(formatCompactVote("en-US", 999_999)).toBe("1,000K");
    expect(formatCompactVote("de-DE", 1_000_000)).toBe("1M");
    expect(formatCompactVote("pt-BR", 1_042_600_000)).toBe("1.042,6M");
  });
});
