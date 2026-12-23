import { memberMetrics } from "@/components/community/members-table/memberMetrics";

it("keeps English TDH decimals, grouping and K/M scaling on a German device", () => {
  const localized = jest
    .spyOn(Number.prototype, "toLocaleString")
    .mockImplementation(function (this: number, locale, options) {
      return new Intl.NumberFormat(locale ?? "de-DE", options).format(this);
    });
  try {
    for (const locale of ["en-US", "en-GB"] as const) {
      expect(memberMetrics(locale, 42.25).formattedTdh).toBe("42.25");
      expect(memberMetrics(locale, 1_000).formattedTdh).toBe("1K");
      expect(memberMetrics(locale, -1_250).formattedTdh).toBe("-1.3K");
      expect(memberMetrics(locale, 1_234_500_000).formattedTdh).toBe(
        "1,234.5M"
      );
    }
    expect(memberMetrics("de-DE", 42.25).formattedTdh).toBe("42,3");
  } finally {
    localized.mockRestore();
  }
});
