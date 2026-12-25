import { renderWithAuth } from "@/__tests__/utils/testContexts";
import LatestDropNextMintSubscribe from "@/components/home/now-minting/LatestDropNextMintSubscribe";
import { isMintingToday } from "@/components/meme-calendar/meme-calendar.helpers";
import { ApiSubscriptionCoverageMode } from "@/generated/models/ApiSubscriptionCoverageMode";
import { ApiSubscriptionCoverageStatus } from "@/generated/models/ApiSubscriptionCoverageStatus";
import { formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";

jest.mock("next/link", () => {
  const { mockNextLinkComponent } = jest.requireActual(
    "@/__tests__/utils/nextLinkMock"
  );

  return {
    __esModule: true,
    default: mockNextLinkComponent,
  };
});

let mockLocale: SupportedLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

const mockRouterPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: (...args: Parameters<typeof mockRouterPush>) =>
      mockRouterPush(...args),
  }),
}));

const mockSeizeConnectFresh = jest.fn();
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    seizeConnectFresh: mockSeizeConnectFresh,
  }),
}));

jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn(),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => ({ country: "US" }),
}));

jest.mock("@/components/meme-calendar/meme-calendar.helpers", () => ({
  __esModule: true,
  getCanonicalNextMintNumber: jest.fn(() => 478),
  getUpcomingMintsAcrossSeasons: jest.fn(() => [
    {
      utcDay: new Date("2026-04-03T00:00:00Z"),
      instantUtc: new Date("2026-04-03T15:40:00Z"),
      meme: 478,
      seasonIndex: 15,
    },
  ]),
  isMintingToday: jest.fn(() => false),
}));

const useQueryMock = useQuery as jest.Mock;
const isMintingTodayMock = isMintingToday as jest.Mock;
const commonApiFetchMock = commonApiFetch as jest.MockedFunction<
  typeof commonApiFetch
>;

function expectReadonlySubscriptionToggle(
  container: HTMLElement,
  tooltipLabel: string,
  checked: boolean
) {
  const statusText = screen.getByTestId("readonly-subscription-toggle-status");
  expect(statusText).toBeInTheDocument();
  expect(statusText).toHaveTextContent(tooltipLabel);
  expect(statusText.tagName).toBe("OUTPUT");
  expect(container).toContainElement(statusText);
  expect(screen.queryByRole("switch", { name: tooltipLabel })).toBeNull();

  const triggerElement = screen.getByTestId(
    "readonly-subscription-toggle-trigger"
  );
  expect(screen.getByRole("img", { name: tooltipLabel })).toBe(triggerElement);
  expect(triggerElement).not.toHaveAttribute("aria-checked");
  expect(triggerElement).not.toHaveAttribute("aria-disabled");
  expect(triggerElement).toHaveAttribute("tabindex", "0");

  const toggle = screen.getByTestId("readonly-subscription-toggle-visual");
  expect(triggerElement).toContainElement(toggle);
  expect(toggle).toHaveAttribute("aria-hidden", "true");
  expect(toggle).toHaveAttribute("data-checked", checked ? "true" : "false");

  const thumb = screen.getByTestId("readonly-subscription-toggle-thumb");
  expect(toggle).toContainElement(thumb);
  if (checked) {
    expect(thumb).toHaveClass("tw-translate-x-4", "tw-bg-white");
  } else {
    expect(thumb).toHaveClass("tw-translate-x-0", "tw-bg-iron-400");
    expect(thumb).not.toHaveClass("tw-bg-white");
  }
}

describe("LatestDropNextMintSubscribe", () => {
  beforeEach(() => {
    isMintingTodayMock.mockReturnValue(false);
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return {
          data: {
            subscribed: true,
            eligibility: 3,
            count: 1,
          },
        };
      }

      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "final"
      ) {
        return {
          data: undefined,
        };
      }

      if (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token"
      ) {
        return {
          data: {
            token_id: queryKey[2],
            count: queryKey[2] === 516 ? 13 : 12,
          },
        };
      }

      return {
        data: null,
        refetch: jest.fn(),
      };
    });
  });

  afterEach(() => {
    mockLocale = "en-US";
    jest.clearAllMocks();
  });

  it("labels an upcoming request above eligibility in the row and its tooltip", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return { data: { subscribed: true, eligibility: 5, count: 7 } };
      }
      if (queryKey[0] === "mint-subscription-counts") {
        return { data: { token_id: 598, count: 5 } };
      }
      return { data: undefined };
    });

    const { container } = renderWithAuth(
      <LatestDropNextMintSubscribe tokenId={598} />
    );
    const label = "Requested 7 · Eligible 5";
    expect(screen.getByText(label, { selector: "span" })).toBeVisible();
    expectReadonlySubscriptionToggle(container, label, true);
    expect(screen.getByText("x5 subscriptions")).toBeVisible();
    expect(screen.queryByText("x7")).not.toBeInTheDocument();
  });

  it("renders the subscribe section for the connected profile", () => {
    const { container } = renderWithAuth(<LatestDropNextMintSubscribe />);

    const awarenessLabel = screen.getByText("Subscription Minting");
    expect(awarenessLabel).toBeInTheDocument();
    const awarenessRow = container.firstElementChild;
    expect(awarenessRow).toContainElement(awarenessLabel);
    expect(awarenessRow).toHaveClass(
      "tw-rounded-xl",
      "tw-border-primary-400/25",
      "tw-bg-primary-500/10",
      "tw-px-4",
      "tw-py-3"
    );
    expect(awarenessRow).not.toHaveClass(
      "tw-rounded-2xl",
      "tw-border-white/5",
      "tw-bg-iron-900/60"
    );
    expect(screen.getByText("x12 subscriptions")).toBeInTheDocument();
    expect(screen.getByText("x1")).toBeInTheDocument();
    expectReadonlySubscriptionToggle(
      container,
      "You are subscribed for x1 copy of this drop.",
      true
    );
    expect(screen.queryByText("Balance")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage" })).toHaveAttribute(
      "href",
      "/test-handle/subscriptions"
    );
    expect(
      screen.getByLabelText("Learn more about The Memes subscriptions")
    ).toHaveAttribute("href", "/about/subscriptions");
  });

  it.each([
    [0, "No subscriptions"],
    [1, "x1 subscription"],
    [2, "x2 subscriptions"],
    [1234, "x1,234 subscriptions"],
  ])("formats an aggregate count of %i", (count, expected) => {
    const defaultImplementation = useQueryMock.getMockImplementation();
    useQueryMock.mockImplementation((options) => {
      if (
        options.queryKey[0] === "mint-subscription-counts" &&
        options.queryKey[1] === "by-token"
      ) {
        return {
          data: {
            token_id: options.queryKey[2],
            count,
          },
        };
      }

      return defaultImplementation?.(options);
    });

    renderWithAuth(<LatestDropNextMintSubscribe />);

    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(screen.queryByText("x0 subscriptions")).not.toBeInTheDocument();
  });

  it.each([
    ["en-GB", 1, "x{n} subscription"],
    ["en-GB", 2, "x{n} subscriptions"],
    ["cs-CZ", 1, "Počet předplatných: x{n}"],
    ["cs-CZ", 2, "Počet předplatných: x{n}"],
    ["cs-CZ", 5, "Počet předplatných: x{n}"],
    ["pl-PL", 21, "Subskrypcje: x{n}"],
    ["pl-PL", 22, "Subskrypcje: x{n}"],
    ["he-IL", 2, "מנויים: x{n}"],
    ["ar", 2, "عدد الاشتراكات: x{n}"],
    ["ar", 11, "عدد الاشتراكات: x{n}"],
  ] as const)(
    "uses the %s subscription label for %i",
    (locale, count, text) => {
      mockLocale = locale;
      const original = useQueryMock.getMockImplementation();
      useQueryMock.mockImplementation((options) => {
        const [group, by, token] = options.queryKey;
        if (group === "mint-subscription-counts" && by === "by-token") {
          return { data: { token_id: token, count } };
        }
        return original?.(options);
      });
      renderWithAuth(<LatestDropNextMintSubscribe />);
      const number = formatNumber(locale, count, { maximumFractionDigits: 0 });
      expect(screen.getByText(text.replace("{n}", number))).toBeInTheDocument();
    }
  );

  it("surfaces connected-profile coverage and routes low runway to top up", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (queryKey[0] === "SUBSCRIPTION_COVERAGE") {
        return {
          data: {
            status: ApiSubscriptionCoverageStatus.RunningLow,
            mode: ApiSubscriptionCoverageMode.Automatic,
            balance_eth: "0.18",
            fully_funded_drops: 2,
          },
        };
      }
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return {
          data: {
            subscribed: true,
            eligibility: 3,
            count: 1,
          },
        };
      }
      if (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token"
      ) {
        return { data: { token_id: 478, count: 12 } };
      }
      return { data: undefined };
    });

    renderWithAuth(<LatestDropNextMintSubscribe />);

    expect(
      screen.getByText("Automatic · 0.18 ETH · 2 drops funded")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Top up" })).toHaveAttribute(
      "href",
      "/test-handle/subscriptions#profile-subscriptions-top-up"
    );
  });

  it("uses a provided token id for upcoming subscription state", () => {
    renderWithAuth(<LatestDropNextMintSubscribe tokenId={516} />);

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["mint-subscription-status", "upcoming", "test-key", 516],
        enabled: true,
      })
    );
  });

  it("keeps the info link stable while subscription count loads", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return {
          data: {
            subscribed: true,
            eligibility: 3,
            count: 1,
          },
        };
      }

      if (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token"
      ) {
        return {
          data: undefined,
          isLoading: true,
        };
      }

      return {
        data: null,
      };
    });

    renderWithAuth(<LatestDropNextMintSubscribe />);

    expect(
      screen.getByRole("status", { name: "Loading subscription count" })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Learn more about The Memes subscriptions")
    ).toHaveAttribute("href", "/about/subscriptions");
  });

  it("renders connected dropped awareness without upcoming status lookup when status source is none", async () => {
    const { container } = renderWithAuth(
      <LatestDropNextMintSubscribe tokenId={516} statusSource="none" />
    );

    expect(screen.getByText("Subscription Minting")).toBeInTheDocument();
    expect(screen.getByText("x13 subscriptions")).toBeInTheDocument();
    expect(
      screen.queryByText("Cannot change active drops")
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Balance")).not.toBeInTheDocument();
    expectReadonlySubscriptionToggle(
      container,
      "Subscription minting is closed for this drop.",
      false
    );
    expect(screen.getByRole("link", { name: "Set up" })).toHaveAttribute(
      "href",
      "/test-handle/subscriptions"
    );
    expect(
      screen.getByLabelText("Learn more about The Memes subscriptions")
    ).toHaveAttribute("href", "/about/subscriptions");
    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["mint-subscription-status", "upcoming", "test-key", 516],
        enabled: false,
      })
    );
    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["mint-subscription-counts", "by-token", 516],
      })
    );
    const countsQuery = useQueryMock.mock.calls.find(([options]) => {
      const queryKey = options.queryKey;
      return (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token" &&
        queryKey[2] === 516
      );
    })?.[0] as
      | { queryFn: (context: { signal: AbortSignal }) => Promise<unknown> }
      | undefined;
    expect(countsQuery).toBeDefined();

    commonApiFetchMock.mockResolvedValueOnce({ token_id: 516, count: 13 });

    await expect(
      countsQuery?.queryFn({ signal: new AbortController().signal })
    ).resolves.toEqual({ token_id: 516, count: 13 });
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "subscriptions/memes/516/count",
      })
    );
  });

  it("shows finalized subscription count for dropped cards when available", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "final"
      ) {
        return {
          data: {
            subscribed_count: 3,
          },
        };
      }

      return {
        data: null,
      };
    });

    const { container } = renderWithAuth(
      <LatestDropNextMintSubscribe tokenId={516} statusSource="none" />
    );

    expect(screen.getByText("x3")).toBeInTheDocument();
    expect(screen.getByText("Subscription Minting")).toBeInTheDocument();
    expectReadonlySubscriptionToggle(
      container,
      "You are subscribed for x3 copies of this drop.",
      true
    );
  });

  it("uses the subscribed fallback tooltip when subscription count is unavailable", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return {
          data: {
            subscribed: true,
            eligibility: 2,
            count: 0,
          },
        };
      }

      if (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token"
      ) {
        return {
          data: { token_id: 478, count: 12 },
        };
      }

      return {
        data: null,
      };
    });

    const { container } = renderWithAuth(<LatestDropNextMintSubscribe />);

    expect(screen.queryByText("x0")).not.toBeInTheDocument();
    expectReadonlySubscriptionToggle(
      container,
      "You are subscribed for this drop.",
      true
    );
  });

  it("disables retries for expected subscription lookup errors", () => {
    renderWithAuth(<LatestDropNextMintSubscribe />);

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: [
          "mint-subscription-status",
          "upcoming",
          expect.any(String),
          expect.any(Number),
        ],
        retry: false,
      })
    );
    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["mint-subscription-counts", "by-token", expect.any(Number)],
        retry: false,
      })
    );
  });

  it("renders awareness when there is no connected profile", () => {
    const { container } = renderWithAuth(<LatestDropNextMintSubscribe />, {
      connectedProfile: null,
    });

    expect(screen.getByText("Subscription Minting")).toBeInTheDocument();
    const setupButton = screen.getByRole("button", { name: "Set up" });
    expect(setupButton).toBeInTheDocument();
    expectReadonlySubscriptionToggle(
      container,
      "Connect to set up subscription minting.",
      false
    );
    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["mint-subscription-counts", "by-token", 478],
        enabled: true,
      })
    );
    fireEvent.click(setupButton);
    expect(mockSeizeConnectFresh).toHaveBeenCalledTimes(1);
    expect(
      screen.getByLabelText("Learn more about The Memes subscriptions")
    ).toHaveAttribute("href", "/about/subscriptions");
  });

  it("renders awareness during an active proxy session", () => {
    const { container } = renderWithAuth(<LatestDropNextMintSubscribe />, {
      activeProfileProxy: {
        id: "proxy-1",
        granted_to: {} as any,
        created_at: Date.now(),
        created_by: {} as any,
        actions: [],
      } as any,
    });

    expectReadonlySubscriptionToggle(
      container,
      "Manage subscriptions from your own profile, not a proxy session.",
      false
    );
    expect(screen.getByText("Subscription Minting")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up" })).toHaveAttribute(
      "href",
      "/test-handle/subscriptions"
    );
  });

  it("renders upcoming state when the profile is not subscribed", () => {
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return {
          data: {
            subscribed: false,
            eligibility: 2,
            count: 1,
          },
        };
      }

      if (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token"
      ) {
        return {
          data: { token_id: 478, count: 12 },
        };
      }

      return {
        data: null,
      };
    });

    const { container } = renderWithAuth(<LatestDropNextMintSubscribe />);

    expect(screen.getByText("Subscription Minting")).toBeInTheDocument();
    expect(screen.queryByText("x1")).not.toBeInTheDocument();
    expectReadonlySubscriptionToggle(
      container,
      "You are not subscribed for this drop.",
      false
    );
    expect(screen.getByRole("link", { name: "Set up" })).toHaveAttribute(
      "href",
      "/test-handle/subscriptions"
    );
  });

  it("renders mint-day messaging when subscription changes are closed", () => {
    isMintingTodayMock.mockReturnValue(true);
    useQueryMock.mockImplementation(({ queryKey }) => {
      if (
        queryKey[0] === "mint-subscription-status" &&
        queryKey[1] === "upcoming"
      ) {
        return {
          data: {
            subscribed: false,
            eligibility: 2,
            count: 1,
          },
        };
      }

      if (
        queryKey[0] === "mint-subscription-counts" &&
        queryKey[1] === "by-token"
      ) {
        return {
          data: { token_id: 478, count: 12 },
        };
      }

      return {
        data: null,
      };
    });

    const { container } = renderWithAuth(<LatestDropNextMintSubscribe />);

    expectReadonlySubscriptionToggle(
      container,
      "Subscription minting cannot be changed on mint day.",
      false
    );
    expect(screen.getByRole("link", { name: "Set up" })).toHaveAttribute(
      "href",
      "/test-handle/subscriptions"
    );
  });
});
