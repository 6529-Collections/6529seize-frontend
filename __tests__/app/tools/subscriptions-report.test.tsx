import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import Page, { generateMetadata } from "@/app/tools/subscriptions-report/page";
import { Capacitor } from "@capacitor/core";
import { AuthContext } from "@/components/auth/Auth";
import { CookieConsentProvider } from "@/components/cookies/CookieConsentContext";
import { publicEnv } from "@/config/env";
import { ProfileConnectedStatus } from "@/entities/IProfile";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { SUPPORTED_LOCALES } from "@/i18n/locales";

const mockDownload = jest.fn();
const mockFetch = jest.fn();
const mockUseDownloader = jest.fn();

jest.mock("react-use-downloader", () => ({
  __esModule: true,
  default: (...args: any[]) => mockUseDownloader(...args),
}));

jest.mock("@/services/auth/auth.utils", () => ({
  getStagingAuth: () => "stag",
  getAuthJwt: () => "jwtToken",
}));

jest.mock("@/components/about/AboutSubscriptionsProfileButton", () => ({
  __esModule: true,
  default: () => <button type="button">Manage</button>,
}));

jest.mock("@/components/meme-calendar/meme-calendar.helpers", () => ({
  __esModule: true,
  displayedSeasonNumberFromIndex: jest.fn((index: number) => index + 1),
  formatFullDate: jest.fn((date: Date) => date.toISOString().slice(0, 10)),
  getCardsRemainingUntilEndOf: jest.fn(() => 2),
  getMintTimelineDetails: jest.fn((mintNumber: number) => ({
    mintNumber,
    mintDayUtc: new Date("2026-07-22T00:00:00.000Z"),
    instantUtc: new Date("2026-07-22T14:40:00.000Z"),
    seasonIndex: 15,
  })),
  getUpcomingMintsAcrossSeasons: jest.fn(() => []),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn((opts) => {
    if (opts?.endpoint === "subscriptions/redeemed-memes-counts") {
      return Promise.resolve({
        count: 0,
        page: 1,
        next: null,
        data: [],
      });
    }
    if (opts?.endpoint === "new_memes_seasons") {
      return Promise.resolve([
        {
          id: 14,
          display: "SZN 14",
        },
        {
          id: 15,
          display: "SZN 15",
        },
      ]);
    }
    return Promise.resolve([]);
  }),
}));

const { commonApiFetch } = require("@/services/api/common-api");
const {
  getCardsRemainingUntilEndOf,
  getMintTimelineDetails,
  getUpcomingMintsAcrossSeasons,
} = require("@/components/meme-calendar/meme-calendar.helpers");

const mockDefaultCommonApiFetch = (opts: any) => {
  if (opts?.endpoint === "subscriptions/redeemed-memes-counts") {
    return Promise.resolve({
      count: 0,
      page: 1,
      next: null,
      data: [],
    });
  }
  if (opts?.endpoint === "new_memes_seasons") {
    return Promise.resolve([
      {
        id: 14,
        display: "SZN 14",
      },
      {
        id: 15,
        display: "SZN 15",
      },
    ]);
  }
  return Promise.resolve([]);
};

const mockCurrentMemeCalendar = (
  body: {
    status: string;
    current: { mint_number: number } | null;
    next?: { mint_number: number; mint_date: string };
  },
  ok = true
) => {
  mockFetch.mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: jest.fn().mockResolvedValue(body),
  });
};

const buildReportCountsApiMock = ({
  activeTokenId = 700,
  activeAirdroppedCount = 4,
  activeSubscribedCount = 11,
  activeMintDate = new Date().toISOString(),
  upcomingCount = 8,
  includeActiveInUpcoming = false,
  pastAirdroppedCount = 9,
  rejectUpcoming = false,
}: {
  activeTokenId?: number | string;
  activeAirdroppedCount?: number;
  activeSubscribedCount?: number;
  activeMintDate?: string;
  upcomingCount?: number | null;
  includeActiveInUpcoming?: boolean;
  pastAirdroppedCount?: number;
  rejectUpcoming?: boolean;
}) => {
  return (opts: any) => {
    if (opts?.endpoint === "subscriptions/redeemed-memes-counts") {
      return Promise.resolve({
        count: 2,
        page: 1,
        next: null,
        data: [
          {
            contract: "0xmemes",
            token_id: activeTokenId,
            count: activeAirdroppedCount,
            name: "Active Meme",
            image_url: "https://images.test/active.png",
            mint_date: activeMintDate,
            szn: 15,
          },
          {
            contract: "0xmemes",
            token_id: 699,
            count: pastAirdroppedCount,
            name: "Past Meme",
            image_url: "https://images.test/past.png",
            mint_date: "2026-01-01T00:00:00.000Z",
            szn: 14,
          },
        ],
      });
    }

    if (opts?.endpoint === "subscriptions/memes/700/count") {
      return Promise.resolve({
        contract: "0xmemes",
        token_id: 700,
        count: activeSubscribedCount,
      });
    }

    if (opts?.endpoint === "subscriptions/upcoming-memes-counts?card_count=2") {
      if (rejectUpcoming) {
        return Promise.reject(new Error("Upcoming unavailable"));
      }

      return Promise.resolve(
        upcomingCount === null
          ? []
          : [
              ...(includeActiveInUpcoming
                ? [
                    {
                      contract: "0xmemes",
                      token_id: activeTokenId,
                      count: activeSubscribedCount,
                    },
                  ]
                : []),
              {
                contract: "0xmemes",
                token_id: 701,
                count: upcomingCount,
              },
            ]
      );
    }

    if (opts?.endpoint === "new_memes_seasons") {
      return Promise.resolve([]);
    }

    return Promise.resolve([]);
  };
};

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: () => ({
    title: "Test Title",
    setTitle: jest.fn(),
    notificationCount: 0,
    setNotificationCount: jest.fn(),
    setWaveData: jest.fn(),
  }),
  useSetTitle: jest.fn(),
  useSetNotificationCount: jest.fn(),
  useSetWaveData: jest.fn(),
  TitleProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("Subscriptions report page", () => {
  const setToast = jest.fn();

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    global.fetch = mockFetch as unknown as typeof fetch;
    mockCurrentMemeCalendar({
      status: "none",
      current: null,
    });
    commonApiFetch.mockImplementation(mockDefaultCommonApiFetch);
    getCardsRemainingUntilEndOf.mockReturnValue(2);
    getUpcomingMintsAcrossSeasons.mockReturnValue([]);
    mockDownload.mockClear();
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      error: null,
      isInProgress: false,
    });
  });

  it("sets title and renders component", async () => {
    const { container } = render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );
    expect(container.firstElementChild).toHaveClass("tailwind-scope");
    await waitFor(() => {
      expect(getCardsRemainingUntilEndOf).toHaveBeenCalledWith("szn");
      expect(commonApiFetch).toHaveBeenCalledTimes(4);
      expect(commonApiFetch).toHaveBeenCalledWith({
        endpoint: "policies/country-check",
        signal: expect.any(AbortSignal),
      });
      expect(mockFetch).toHaveBeenCalledWith("/api/meme-calendar/current");
      expect(commonApiFetch).toHaveBeenCalledWith({
        endpoint: "subscriptions/upcoming-memes-counts?card_count=2",
      });
      expect(commonApiFetch).toHaveBeenCalledWith({
        endpoint: "subscriptions/redeemed-memes-counts",
        params: {
          page_size: "10",
          page: "1",
        },
      });
      expect(commonApiFetch).toHaveBeenCalledWith({
        endpoint: "new_memes_seasons",
      });
    });
  });

  it.each(SUPPORTED_LOCALES)(
    "keeps report headings and accessible purchase links readable in %s",
    async (locale) => {
      jest.spyOn(navigator, "languages", "get").mockReturnValue([locale]);
      render(
        <AuthContext.Provider
          value={{
            connectedProfile: null,
            fetchingProfile: false,
            connectionStatus: ProfileConnectedStatus.NOT_CONNECTED,
            receivedProfileProxies: [],
            activeProfileProxy: null,
            showWaves: false,
            sessionUpgradeRequired: false,
            requestAuth: async () => ({ success: false }),
            setActiveProfileProxy: jest.fn(),
            setToast,
          }}
        >
          <CookieConsentProvider>
            <Page />
          </CookieConsentProvider>
        </AuthContext.Provider>
      );
      expect(
        screen.getByRole("heading", {
          name: t(locale, "tools.contents.pages.subscriptionsReport"),
        })
      ).toBeInTheDocument();
      const link = await screen.findByRole("link", {
        name: t(locale, "tools.subscriptionsReport.learnMore.ariaLabel"),
      });
      expect(link).toHaveTextContent(
        t(locale, "tools.subscriptionsReport.learnMore.label")
      );
      expect(link).toHaveAttribute("href", "/about/subscriptions");
      expect(
        await screen.findAllByText(t(locale, "tools.subscriptionsReport.empty"))
      ).not.toHaveLength(0);
    }
  );

  it("moves the live calendar mint into the active drop section", async () => {
    getUpcomingMintsAcrossSeasons.mockReturnValue([
      {
        meme: 701,
        seasonIndex: 15,
        utcDay: new Date("2026-01-03T00:00:00.000Z"),
      },
    ]);
    mockCurrentMemeCalendar({
      status: "live",
      current: {
        mint_number: 700,
      },
    });
    commonApiFetch.mockImplementation(
      buildReportCountsApiMock({
        activeMintDate: "2026-07-06T00:00:00.000Z",
        activeTokenId: "700",
        includeActiveInUpcoming: true,
      })
    );

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    const activeDrop = await screen.findByTestId(
      "subscriptions-report-active-drop"
    );
    expect(activeDrop).toHaveTextContent("#700 - Active Meme");
    expect(
      within(activeDrop).getAllByText("Subscribed").length
    ).toBeGreaterThan(0);
    expect(
      within(activeDrop).getAllByText("Airdropped").length
    ).toBeGreaterThan(0);
    expect(activeDrop).toHaveTextContent("x11");
    expect(activeDrop).toHaveTextContent("x4");

    const pastDrops = screen.getByTestId("subscriptions-report-past-drops");
    expect(within(pastDrops).queryByText("#700 - Active Meme")).toBeNull();
    expect(within(pastDrops).getByText("#699 - Past Meme")).toBeInTheDocument();
    const upcomingDrops = screen.getByTestId(
      "subscriptions-report-upcoming-drops"
    );
    expect(within(upcomingDrops).queryByText("The Memes #700")).toBeNull();
    expect(
      within(upcomingDrops).getByText(/Upcoming counts are estimates/)
    ).toBeVisible();
    expect(
      within(activeDrop).queryByText(/Upcoming counts are estimates/)
    ).toBeNull();
    expect(
      within(pastDrops).queryByText(/Upcoming counts are estimates/)
    ).toBeNull();
    expect(
      within(upcomingDrops).getByText("The Memes #701")
    ).toBeInTheDocument();

    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: "subscriptions/memes/700/count",
    });
    expect(mockFetch).toHaveBeenCalledWith("/api/meme-calendar/current");
    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: "subscriptions/upcoming-memes-counts?card_count=2",
    });
  });

  it("keeps a redeemed mint-day card active and derives a missing upcoming calendar row by token id", async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    getUpcomingMintsAcrossSeasons.mockReturnValue([
      {
        meme: 700,
        seasonIndex: 15,
        utcDay: new Date("2026-07-20T00:00:00.000Z"),
      },
    ]);
    getMintTimelineDetails.mockReturnValue({
      mintNumber: 701,
      mintDayUtc: new Date("2026-07-22T00:00:00.000Z"),
      instantUtc: new Date("2026-07-22T14:40:00.000Z"),
      seasonIndex: 15,
    });
    mockCurrentMemeCalendar({
      status: "none",
      current: null,
      next: {
        mint_number: 700,
        mint_date: `${todayUtc}T14:40:00.000Z`,
      },
    });
    commonApiFetch.mockImplementation(buildReportCountsApiMock({}));

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    const activeDrop = await screen.findByTestId(
      "subscriptions-report-active-drop"
    );
    expect(activeDrop).toHaveTextContent("#700 - Active Meme");

    const pastDrops = screen.getByTestId("subscriptions-report-past-drops");
    expect(within(pastDrops).queryByText("#700 - Active Meme")).toBeNull();

    const upcomingDrops = screen.getByTestId(
      "subscriptions-report-upcoming-drops"
    );
    expect(upcomingDrops).toHaveTextContent("The Memes #701");
    expect(upcomingDrops).toHaveTextContent("2026-07-22");
    expect(upcomingDrops).not.toHaveTextContent("2026-07-20");
    expect(getMintTimelineDetails).toHaveBeenCalledWith(701);
  });

  it("exposes semantic row-wide meme card links", async () => {
    getUpcomingMintsAcrossSeasons.mockReturnValue([
      {
        meme: 701,
        seasonIndex: 15,
        utcDay: new Date("2026-01-03T00:00:00.000Z"),
      },
    ]);
    mockCurrentMemeCalendar({
      status: "live",
      current: {
        mint_number: 700,
      },
    });
    commonApiFetch.mockImplementation(buildReportCountsApiMock({}));

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    const activeLink = await screen.findByRole("link", {
      name: "View The Memes card #700 - Active Meme",
    });
    const activeDrop = screen.getByTestId("subscriptions-report-active-drop");
    expect(
      within(activeDrop).getAllByText("Subscribed").length
    ).toBeGreaterThan(0);
    expect(
      within(activeDrop).getAllByText("Airdropped").length
    ).toBeGreaterThan(0);
    expect(activeLink).toHaveAttribute("href", "/the-memes/700");
    expect(activeLink).toHaveClass("tw-grid", "tw-no-underline");
    expect(activeLink).toHaveClass("tw-grid-cols-2");
    expect(activeLink.className).not.toContain("before:");
    expect(within(activeLink).getByText("x11")).toBeInTheDocument();
    expect(within(activeLink).getByText("x4")).toBeInTheDocument();
    expect(within(activeLink).getByText("Subscribed")).toHaveClass(
      "sm:tw-hidden"
    );
    expect(within(activeLink).getByText("Airdropped")).toHaveClass(
      "sm:tw-hidden"
    );
    activeLink.focus();
    expect(activeLink).toHaveFocus();

    const upcomingLink = screen.getByRole("link", {
      name: "View The Memes card #701",
    });
    const upcomingDrops = screen.getByTestId(
      "subscriptions-report-upcoming-drops"
    );
    expect(
      within(upcomingDrops).getAllByText("Subscriptions").length
    ).toBeGreaterThan(0);
    expect(upcomingLink).toHaveAttribute("href", "/the-memes/701");
    expect(upcomingLink).toHaveClass("tw-grid", "tw-no-underline");
    expect(upcomingLink).toHaveClass("tw-grid-cols-[minmax(0,1fr)_auto]");
    expect(upcomingLink.className).not.toContain("before:");
    expect(within(upcomingLink).getByText("x8")).toBeInTheDocument();
    expect(within(upcomingLink).getByText("Subscriptions: 8")).toHaveClass(
      "tw-sr-only"
    );

    const pastLink = screen.getByRole("link", {
      name: "View The Memes card #699 - Past Meme",
    });
    const pastDrops = screen.getByTestId("subscriptions-report-past-drops");
    expect(
      within(pastDrops).getAllByText("Subscriptions").length
    ).toBeGreaterThan(0);
    expect(pastLink).toHaveAttribute("href", "/the-memes/699");
    expect(pastLink).toHaveClass("tw-grid", "tw-no-underline");
    expect(pastLink).toHaveClass("tw-grid-cols-[minmax(0,1fr)_auto]");
    expect(pastLink.className).not.toContain("before:");
    expect(within(pastLink).getByText("x9")).toBeInTheDocument();
    expect(within(pastLink).getByText("Subscriptions: 9")).toHaveClass(
      "tw-sr-only"
    );
  });

  it("formats active, upcoming, and past counts with locale separators", async () => {
    getUpcomingMintsAcrossSeasons.mockReturnValue([
      {
        meme: 701,
        seasonIndex: 15,
        utcDay: new Date("2026-01-03T00:00:00.000Z"),
      },
    ]);
    mockCurrentMemeCalendar({
      status: "live",
      current: {
        mint_number: 700,
      },
    });
    commonApiFetch.mockImplementation(
      buildReportCountsApiMock({
        activeAirdroppedCount: 1000,
        activeSubscribedCount: 1234,
        pastAirdroppedCount: 9876,
        upcomingCount: 4567,
      })
    );

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    const activeDrop = await screen.findByTestId(
      "subscriptions-report-active-drop"
    );
    expect(activeDrop).toHaveTextContent("x1,234");
    expect(activeDrop).toHaveTextContent("x1,000");

    const upcomingDrops = screen.getByTestId(
      "subscriptions-report-upcoming-drops"
    );
    expect(within(upcomingDrops).getByText("x4,567")).toBeInTheDocument();

    const pastDrops = screen.getByTestId("subscriptions-report-past-drops");
    expect(within(pastDrops).getByText("x9,876")).toBeInTheDocument();
  });

  it("keeps active and past drops when upcoming counts fail", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockCurrentMemeCalendar({
      status: "live",
      current: {
        mint_number: 700,
      },
    });
    commonApiFetch.mockImplementation(
      buildReportCountsApiMock({ rejectUpcoming: true })
    );

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    const activeDrop = await screen.findByTestId(
      "subscriptions-report-active-drop"
    );
    expect(activeDrop).toHaveTextContent("#700 - Active Meme");
    expect(activeDrop).toHaveTextContent("x11");

    const pastDrops = screen.getByTestId("subscriptions-report-past-drops");
    expect(within(pastDrops).getByText("#699 - Past Meme")).toBeInTheDocument();
    expect(within(pastDrops).queryByText("#700 - Active Meme")).toBeNull();

    expect(consoleError).toHaveBeenCalledWith(
      "Failed to fetch upcoming subscriptions:",
      expect.any(Error)
    );
  });

  it("downloads redeemed meme counts csv for all seasons by default", async () => {
    const user = userEvent.setup();

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    await user.click(await screen.findByRole("button", { name: "Download" }));

    await waitFor(() => {
      expect(mockUseDownloader).toHaveBeenCalledWith({
        headers: {
          "x-6529-auth": "stag",
          Authorization: "Bearer jwtToken",
        },
      });
    });

    expect(mockDownload).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/subscriptions/redeemed-memes-counts/download",
      "redeemed-meme-subscription-counts-all-seasons.csv"
    );
  });

  it("says Save or share for the csv in the phone apps", async () => {
    // The phone apps hand the file to the system share panel.
    const nativeSpy = jest
      .spyOn(Capacitor, "isNativePlatform")
      .mockReturnValue(true);
    try {
      render(
        <AuthContext.Provider value={{ setToast } as any}>
          <CookieConsentProvider>
            <Page />
          </CookieConsentProvider>
        </AuthContext.Provider>
      );

      expect(
        await screen.findByRole("button", { name: "Save or share" })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Download" })
      ).not.toBeInTheDocument();
    } finally {
      nativeSpy.mockRestore();
    }
  });

  it("offers Download and Share for the csv in apps that save to the phone", async () => {
    const nativeSpy = jest
      .spyOn(Capacitor, "isNativePlatform")
      .mockReturnValue(true);
    const pluginSpy = jest
      .spyOn(Capacitor, "isPluginAvailable")
      .mockImplementation((name) => name === "MediaSave");
    try {
      render(
        <AuthContext.Provider value={{ setToast } as any}>
          <CookieConsentProvider>
            <Page />
          </CookieConsentProvider>
        </AuthContext.Provider>
      );

      expect(
        await screen.findByRole("button", { name: "Download" })
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Save or share" })
      ).not.toBeInTheDocument();
    } finally {
      nativeSpy.mockRestore();
      pluginSpy.mockRestore();
    }
  });

  it("includes the selected season in the csv download request", async () => {
    const user = userEvent.setup();

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    await user.selectOptions(
      await screen.findByLabelText("Redeemed meme subscription counts season"),
      "14"
    );
    await user.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() => {
      expect(mockDownload).toHaveBeenCalledWith(
        "https://api.test.6529.io/api/subscriptions/redeemed-memes-counts/download?szn=14",
        "redeemed-meme-subscription-counts-szn-14.csv"
      );
    });
  });

  it("shows loading state while csv download is in progress", async () => {
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      error: null,
      isInProgress: true,
    });

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    expect(
      await screen.findByRole("button", { name: "Downloading" })
    ).toBeDisabled();
    expect(mockDownload).not.toHaveBeenCalled();
  });

  it("shows a toast when the csv download fails", async () => {
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      error: {
        errorMessage: "CSV export failed",
      },
      isInProgress: false,
    });

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <CookieConsentProvider>
          <Page />
        </CookieConsentProvider>
      </AuthContext.Provider>
    );

    await screen.findByRole("button", { name: "Download" });

    await waitFor(() => {
      expect(setToast).toHaveBeenCalledWith({
        message: "CSV export failed",
        type: "error",
      });
    });
  });

  it("exposes metadata", async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toEqual("Subscriptions Report | Tools");
    expect(metadata.description).toEqual(
      `${t(DEFAULT_LOCALE, "pageMetadata.subscriptionsReport.description")} | ${new URL(publicEnv.BASE_ENDPOINT).hostname}`
    );
  });
});
