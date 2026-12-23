import { act, render, screen, within } from "@testing-library/react";
import ReviewbotUsageDashboard, {
  ReviewbotUsageLoading,
} from "@/components/reviewbot-usage/ReviewbotUsageDashboard";
import { getReviewbotDashboardData } from "@/components/reviewbot-usage/reviewbotUsageData";
import { formatInteger, formatNumber } from "@/i18n/format";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getMessageLocale, loadLocaleMessages, t } from "@/i18n/messages";
import { usageSummarySchema } from "@/services/reviewbot-usage-api";

afterEach(() => {
  act(() => saveLanguagePreference(null));
});

const summary = usageSummarySchema.parse({
  ok: true,
  totals: { reviewRuns: 12345, costUsd: 1325.5 },
  range: { from: "2026-01-01", to: "2026-01-31" },
  byRepo: [{ key: "sample/repo", reviewRuns: 12345, costUsd: 1325.5 }],
  analysis: {
    topCostRequestor: { key: "omitted-requestor" },
    topCostPrAuthor: { key: "omitted-author" },
    topCostPr: { key: "omitted-PR" },
  },
});
const result = getReviewbotDashboardData({ status: "ok", summary });

it("keeps optional author, requestor and PR analysis out of browser props", () => {
  expect(summary.analysis.topCostRequestor?.key).toBe("omitted-requestor");
  expect(summary.analysis.topCostPrAuthor?.key).toBe("omitted-author");
  expect(summary.analysis.topCostPr?.key).toBe("omitted-PR");
  expect(JSON.stringify(result)).not.toContain("omitted-");
});

it("switches loaded status, table names and values without a new request", async () => {
  render(<ReviewbotUsageDashboard result={result} />);
  for (const locale of MESSAGE_LOCALES) {
    await loadLocaleMessages(locale);
    act(() => saveLanguagePreference(locale));
    const title = t(locale, "reviewbotUsage.sections.repositories");
    const scrollRegion = screen.getByRole("region", {
      name: t(locale, "reviewbotUsage.table.scrollableLabel", { title }),
    });
    expect(scrollRegion).toHaveAttribute("tabindex", "0");
    const table = within(scrollRegion).getByRole("table", { name: title });
    expect(
      within(table).getByRole("rowheader", { name: "sample/repo" })
    ).toBeInTheDocument();
    const reviewRuns = formatInteger(locale, 12345);
    const cost = formatNumber(locale, 1325.5, {
      currency: "USD",
      style: "currency",
      maximumFractionDigits: 2,
    });
    expect(table.textContent).toContain(cost);
    expect(table.textContent).toContain(reviewRuns);
    expect(screen.getByRole("status").textContent).toBe(
      t(locale, "reviewbotUsage.status.loaded", {
        dailyRows: formatInteger(locale, 0),
        reviewRuns,
      })
    );
  }
});

it("localizes feedback while preserving the HTTP status", async () => {
  const locale = "pt-BR";
  await loadLocaleMessages(locale);
  saveLanguagePreference(locale);
  const { rerender } = render(<ReviewbotUsageLoading />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent(t(locale, "reviewbotUsage.status.loading"));
  expect(status.closest('[aria-busy="true"]')).toBeNull();
  const failure = getReviewbotDashboardData({
    status: "unavailable",
    failure: { kind: "http", status: 503 },
    message: "Server diagnostic",
  });
  rerender(<ReviewbotUsageDashboard result={failure} />);
  const key = "reviewbotUsage.unavailable.http";
  const alert = screen.getByRole("alert");
  expect(alert).not.toHaveTextContent("Server diagnostic");
  expect(
    within(alert).getByText(t(locale, key, { status: 503 }))
  ).toHaveAttribute("lang", getMessageLocale(locale, key));
});
