import {
  formatCompactNumber,
  formatPercent,
} from "@/app/network/health/utils/formatNumbers";

it("keeps English precision and signed changes", () => {
  expect(formatCompactNumber("en-US", 1_230_000_000)).toBe("1.23B");
  expect(formatCompactNumber("en-US", 1_299_000, true)).toBe("+1.3M");
  expect(formatCompactNumber("en-US", -2_500, true)).toBe("-2.5K");
  expect(formatPercent("en-US", null)).toBe("N/A");
});

it("uses localized percent placement with the API percentage scale", () => {
  expect(formatPercent("tr-TR", 12.34)).toBe("+%12");
  expect(formatPercent("de-DE", -35)).toBe("-35\u00a0%");
  expect(formatPercent("ru-RU", null)).toBe("—");
  expect(formatCompactNumber("fr-FR", 3.2)).toBe("3,2");
});
