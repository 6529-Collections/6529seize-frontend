import CommunityStats from "@/components/communityStats/CommunityStats";
import { TitleProvider, useTitleText } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { ApiGlobalTdhHistoryPage } from "@/generated/models/ApiGlobalTdhHistoryPage";
import { render, screen, waitFor } from "@testing-library/react";

const fetchUrlMock = jest.fn();
const mockBarData = jest.fn();

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

jest.mock("@/services/6529api", () => ({
  fetchUrl: (...args: any[]) => fetchUrlMock(...args),
}));

jest.mock("react-chartjs-2", () => ({
  Bar: ({ data }: { data: unknown }) => {
    mockBarData(data);
    return <div data-testid="chart" />;
  },
}));

function setup() {
  const latest = {
    date: "2024-01-02",
    block: 0,
    created_tdh: 0,
    destroyed_tdh: 0,
    net_tdh: 0,
    created_boosted_tdh: 0,
    destroyed_boosted_tdh: 0,
    net_boosted_tdh: 50000000,
    created_tdh__raw: 0,
    destroyed_tdh__raw: 0,
    net_tdh__raw: 0,
    created_balance: 0,
    destroyed_balance: 0,
    net_balance: 0,
    memes_balance: 0,
    gradients_balance: 0,
    nextgen_balance: 0,
    total_boosted_tdh: 600000000,
    total_tdh: 0,
    total_tdh__raw: 0,
    gradients_boosted_tdh: 0,
    gradients_tdh: 0,
    gradients_tdh__raw: 0,
    memes_boosted_tdh: 0,
    memes_tdh: 0,
    memes_tdh__raw: 0,
    total_consolidated_wallets: 0,
    total_wallets: 0,
  };
  const earlier = {
    ...latest,
    date: "2024-01-01",
    total_boosted_tdh: 550000000,
  };
  fetchUrlMock.mockResolvedValue({
    count: 2,
    page: 1,
    next: null,
    data: [latest, earlier],
  } satisfies ApiGlobalTdhHistoryPage);
}

function TitleProbe() {
  const { title } = useTitleText();
  return <span data-testid="page-title">{title}</span>;
}

describe("CommunityStats", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    setup();
  });

  it("localizes both parts of the network stats title", async () => {
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    render(
      <TitleProvider>
        <TitleProbe />
        <CommunityStats />
      </TitleProvider>
    );

    await screen.findAllByTestId("chart");
    const stats = t("de-DE", "networkBrowse.headingNetworkStats");
    expect(screen.getByTestId("page-title").textContent).toBe(
      `${stats} | Netzwerk`
    );
  });

  it("shows estimates from the latest snapshot and charts from oldest to newest", async () => {
    render(
      <TitleProvider>
        <CommunityStats />
      </TitleProvider>
    );

    await waitFor(() => expect(fetchUrlMock).toHaveBeenCalled());
    expect(fetchUrlMock).toHaveBeenCalledWith(
      `https://api.test.6529.io/api/tdh_global_history?page_size=10&page=1`
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Network TDH Stats/i })
      ).toBeInTheDocument();
    });

    expect(screen.getByText("Network TDH")).toBeInTheDocument();
    expect(screen.getByText("600,000,000")).toBeInTheDocument();
    expect(screen.getByText("Estimated days until 750M")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getAllByTestId("chart")).toHaveLength(4);
    expect(mockBarData).toHaveBeenCalledWith(
      expect.objectContaining({
        labels: ["2024-01-01", "2024-01-02"],
        datasets: expect.arrayContaining([
          expect.objectContaining({ data: [550000000, 600000000] }),
        ]),
      })
    );
  });
});
