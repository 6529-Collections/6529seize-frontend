import ReviewbotAdminDashboard from "@/components/reviewbot-admin/ReviewbotAdminDashboard";
import {
  AdminTable,
  AdminTopCost,
} from "@/components/reviewbot-admin/ReviewbotAdminDisplay";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";
import { render, screen, within } from "@testing-library/react";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));

const mockLocale = jest.mocked(useBrowserLocale);

describe("6529bot admin", () => {
  it.each(MESSAGE_LOCALES)(
    "keeps the gate closed in %s and declares the displayed language",
    (locale) => {
      mockLocale.mockReturnValue(locale);
      render(
        <ReviewbotAdminDashboard
          result={{ status: "forbidden", message: "Internal detail" }}
        />
      );
      const key = "reviewbotAdmin.forbidden.title";
      const heading = screen.getByRole("heading", {
        name: t(locale, key),
        level: 1,
      });
      expect(within(heading).getByText(t(locale, key))).toHaveAttribute(
        "lang",
        getMessageLocale(locale, key)
      );
      expect(screen.queryByText("Internal detail")).not.toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    }
  );

  it("formats dollars and percentage points and keeps scrollable tables keyboard accessible", () => {
    mockLocale.mockReturnValue("de-DE");
    const title = t("de-DE", "reviewbotUsage.sections.repositories");
    render(
      <AdminTable title="repositories" count={1}>
        <tbody>
          <tr>
            <td>
              <AdminTopCost name="repo" cost={1234.5} percent={12.5} />
            </td>
          </tr>
        </tbody>
      </AdminTable>
    );
    const region = screen.getByRole("region", {
      name: t("de-DE", "reviewbotUsage.table.scrollableLabel", { title }),
    });
    expect(region).toHaveAttribute("tabindex", "0");
    const table = within(region).getByRole("table", { name: title });
    expect(table).toHaveTextContent(/repo.*1\.234,50.*\$.*12,5\s*%/u);
  });

  it("shows HTTP codes as identifiers and leaves unrendered endpoint details on the server", () => {
    mockLocale.mockReturnValue("en-US");
    const unavailable = {
      status: "unavailable",
      failure: { kind: "http", status: 503 },
      message: "Internal detail",
    } as const;
    render(
      <ReviewbotAdminDashboard
        result={{
          status: "ok",
          dashboard: {
            actor: "operator",
            range: {},
            totals: {
              reviewRuns: 1,
              uniquePrs: 1,
              totalTokens: 1000,
              budgetSkippedRuns: 0,
              costUsd: 1.5,
              averageCostPerPrUsd: 1.5,
              averageCostPerReviewRunUsd: 1.5,
            },
            summary: unavailable,
            budgetStatus: unavailable,
            modelPriceStatus: unavailable,
            alertStatus: unavailable,
            runtimeStatus: {
              status: "ok",
              data: { ok: true, status: { warnings: ["internal warning"] } },
            },
            jobEvents: unavailable,
            runClaims: unavailable,
          },
        }}
      />
    );
    expect(screen.getAllByText(/HTTP 503/u)).toHaveLength(6);
    expect(screen.getAllByText("$1.50")).toHaveLength(3);
    expect(screen.getByText("1,000")).toBeInTheDocument();
    expect(screen.queryByText(/internal/i)).not.toBeInTheDocument();
  });
});
