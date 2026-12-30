import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import MetricCard from "@/app/network/health/components/MetricCard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MetricData } from "@/hooks/useCommunityMetrics";
import { loadLocaleMessages } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));
jest.mock("@/components/utils/tooltip/CustomTooltip", () => ({
  __esModule: true,
  default: ({
    content,
    children,
  }: {
    readonly content: string;
    readonly children: ReactNode;
  }) => <span title={content}>{children}</span>,
}));

function metric(previous: number): MetricData {
  return {
    current: { eventCount: 11, valueCount: 300, periodStart: 1, periodEnd: 2 },
    previous: {
      eventCount: 4,
      valueCount: previous,
      periodStart: 0,
      periodEnd: 1,
    },
    eventCountChangePercent: null,
    valueCountChangePercent: null,
  };
}

const card = (
  <MetricCard
    title="TDH"
    dailyData={metric(12.5)}
    weeklyData={metric(42.5)}
    icon={null}
    iconBgColor=""
    accentColor=""
    useValueCount
    suffix=" TDH"
  />
);

it("keeps English day and week comparisons and value tooltips", () => {
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  render(card);
  expect(screen.getByTitle("12.5 TDH").closest("p")).toHaveTextContent(
    "vs 12.5 TDH prev day"
  );
  expect(screen.getByTitle("42.5 TDH").closest("p")).toHaveTextContent(
    "vs 42.5 TDH prev week"
  );
});

it("lets the translation place the period before the localized value and its tooltip", async () => {
  await loadLocaleMessages("de-DE");
  jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
  render(card);
  expect(screen.getByTitle("12,5 TDH").closest("p")).toHaveTextContent(
    "Vergleich (Vortag): 12,5 TDH"
  );
  expect(screen.getByTitle("42,5 TDH").closest("p")).toHaveTextContent(
    "Vergleich (Vorwoche): 42,5 TDH"
  );
});
