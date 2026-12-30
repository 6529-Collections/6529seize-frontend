import { t } from "@/i18n/messages";
import UserPageCollectedStats from "@/components/user/collected/UserPageCollectedStats";
import { useAuth } from "@/components/auth/Auth";
import { getCollectedClick } from "@/components/user/collected/collectedTracking";
import type { UserPageStatsInitialData } from "@/components/user/stats/userPageStats.types";
import { CollectedCollectionType } from "@/entities/IProfile";
import { commonApiFetch } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { cloneElement, isValidElement, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useDesktopSeasonRowCapacity } from "@/components/user/collected/stats/useDesktopSeasonRowCapacity";
import { renderToString } from "react-dom/server";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));

jest.mock("@/components/user/stats/UserPageStatsDetailsContent", () => ({
  __esModule: true,
  default: (props: {
    seasons: unknown[];
    tdh: unknown;
    ownerBalance: unknown;
    balanceMemes: unknown[];
    locale: string;
  }) => (
    <div
      data-testid="details"
      data-seasons={props.seasons.length}
      data-has-tdh={String(Boolean(props.tdh))}
      data-has-owner-balance={String(Boolean(props.ownerBalance))}
      data-balance-memes={props.balanceMemes.length}
      data-locale={props.locale}
    />
  ),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const mockReplace = jest.fn();
const nativeReplaceState = globalThis.history.replaceState.bind(
  globalThis.history
);
const mockRouterReplace = jest.fn();
jest.mock("next/navigation", () => ({
  useSearchParams: jest.fn(),
  usePathname: () => "/punk6529/collected",
  useRouter: () => ({ replace: mockRouterReplace }),
}));

jest.mock(
  "@/components/user/collected/stats/useDesktopSeasonRowCapacity",
  () => ({
    useDesktopSeasonRowCapacity: jest.fn(),
  })
);

const apiMock = commonApiFetch as jest.Mock;
const useAuthMock = useAuth as jest.Mock;
const useSearchParamsMock = useSearchParams as jest.Mock;
const useDesktopSeasonRowCapacityMock =
  useDesktopSeasonRowCapacity as jest.Mock;

const profile = {
  id: "profile-punk6529",
  handle: "punk6529",
  wallets: [{ wallet: "0x1" }],
  consolidation_key: "key",
} as any;

const collectedStats = {
  boost: 1.76,
  nextgen_balance: 62,
  gradients_balance: 3,
  memes_balance: 3107,
  unique_memes: 465,
  seasons: [
    {
      season: "Season 1",
      total_cards_in_season: 47,
      sets_held: 1,
      partial_set_unique_cards_held: 0,
      total_cards_held: 748,
    },
    {
      season: "Season 2",
      total_cards_in_season: 39,
      sets_held: 1,
      partial_set_unique_cards_held: 26,
      total_cards_held: 1413,
    },
    {
      season: "Season 3",
      total_cards_in_season: 32,
      sets_held: 0,
      partial_set_unique_cards_held: 0,
      total_cards_held: 0,
    },
  ],
} as const;

const buildInitialStatsData = (
  overrides: Partial<UserPageStatsInitialData> = {}
): UserPageStatsInitialData => ({
  initialActiveAddress: null,
  initialCollectedStats: collectedStats as any,
  initialSeasons: [],
  initialTdh: undefined,
  initialOwnerBalance: undefined,
  initialBalanceMemes: [],
  ...overrides,
});

const renderWithQueryClient = (ui: ReactNode) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const view = (
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
  const result = render(view);
  mockReplace.mockImplementation((href: string) => {
    useSearchParamsMock.mockReturnValue(
      new URL(href, "https://6529.io").searchParams
    );
    result.rerender(
      <QueryClientProvider client={queryClient}>
        {isValidElement(ui) ? cloneElement(ui) : ui}
      </QueryClientProvider>
    );
  });
  return result;
};

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });

  return {
    promise,
    resolve,
  };
};

describe("UserPageCollectedStats", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({
      connectedProfile: profile,
      isAuthenticated: true,
      isDirectProfileSession: true,
      fetchingProfile: false,
      activeProfileProxy: null,
    });
    nativeReplaceState(null, "", "/punk6529/collected");
    jest
      .spyOn(globalThis.history, "replaceState")
      .mockImplementation((data, unused, url) => {
        nativeReplaceState(data, unused, url);
        const href = globalThis.location.pathname + globalThis.location.search;
        useSearchParamsMock.mockReturnValue(
          new URLSearchParams(globalThis.location.search)
        );
        mockReplace(href);
      });
    apiMock.mockClear();
    apiMock.mockResolvedValue({});
    mockReplace.mockReset();
    mockRouterReplace.mockReset();
    useSearchParamsMock.mockReturnValue(new URLSearchParams());
    useDesktopSeasonRowCapacityMock.mockReturnValue({
      containerRef: { current: null },
      visibleSeasonCount: null,
      isDesktopLayout: false,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [
      "another profile",
      { connectedProfile: { ...profile, id: "other-profile" } },
    ],
    [
      "a signed-out visitor",
      { connectedProfile: null, isAuthenticated: false },
    ],
    ["unverified authentication", { isAuthenticated: undefined }],
    ["unresolved session scope", { isDirectProfileSession: undefined }],
    ["a non-direct session", { isDirectProfileSession: false }],
    ["expired authentication", { isAuthenticated: false }],
    ["a loading profile", { fetchingProfile: true }],
    ["a proxy session", { activeProfileProxy: { id: "proxy" } }],
    [
      "an unresolved identity",
      { connectedProfile: { ...profile, id: undefined } },
    ],
  ])("omits personal actions and their row for %s", (_scenario, overrides) => {
    useAuthMock.mockReturnValue({ ...useAuthMock(), ...overrides });
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );

    expect(
      screen.queryByRole("link", { name: "Complete my set" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Manage orders" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("collected-purchase-actions")
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Details" })).toBeVisible();
    expect(screen.getByText("2/3 started")).toBeVisible();
  });

  it("keeps the owner's season goal and order destinations with a custody wallet filter", () => {
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress="0x0000000000000000000000000000000000000001"
        activeSeasonNumber={2}
        initialStatsData={buildInitialStatsData()}
      />
    );

    expect(
      screen.getByRole("link", { name: "Complete my set" })
    ).toHaveAttribute(
      "href",
      "/collect?collection=memes&intent=season&definition=2"
    );
    expect(screen.getByRole("link", { name: "Manage orders" })).toHaveAttribute(
      "href",
      "/collect/orders"
    );
  });

  it("removes personal actions when the connected account changes or disconnects", () => {
    const client = new QueryClient();
    const ui = () => (
      <QueryClientProvider client={client}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(ui());
    expect(screen.getByTestId("collected-purchase-actions")).toBeVisible();

    useAuthMock.mockReturnValue({
      ...useAuthMock(),
      connectedProfile: { ...profile, id: "another-account" },
    });
    rerender(ui());
    expect(
      screen.queryByTestId("collected-purchase-actions")
    ).not.toBeInTheDocument();

    useAuthMock.mockReturnValue({
      ...useAuthMock(),
      connectedProfile: profile,
    });
    rerender(ui());
    expect(screen.getByTestId("collected-purchase-actions")).toBeVisible();

    useAuthMock.mockReturnValue({
      ...useAuthMock(),
      connectedProfile: null,
      isAuthenticated: false,
    });
    rerender(ui());
    expect(
      screen.queryByTestId("collected-purchase-actions")
    ).not.toBeInTheDocument();
  });

  it("does not include personal collecting actions in server HTML even for an owner", () => {
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );
    expect(html).not.toContain("collected-purchase-actions");
    expect(html).not.toContain("Complete my set");
    expect(html).not.toContain("Manage orders");
  });

  it("opens with a loading state and closes without waiting for its requests", async () => {
    const pending = createDeferred<unknown>();
    apiMock.mockReturnValue(pending.promise);
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading collection details"
    );
    fireEvent.click(screen.getByRole("button", { name: "Hide Details" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Details" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    expect(mockRouterReplace).not.toHaveBeenCalled();
    await act(async () => {
      pending.resolve([]);
    });
  });

  it("composes rapid toggles from the current URL and preserves filters and the anchor", () => {
    nativeReplaceState(
      null,
      "",
      "/punk6529/collected?collection=memelab&page=3#collected-card-memelab-65"
    );
    useSearchParamsMock.mockReturnValue(
      new URLSearchParams(globalThis.location.search)
    );
    const { rerender } = renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );
    // Hold the router subscription still to exercise repeated clicks before a render.
    mockReplace.mockImplementation(() => undefined);
    const button = screen.getByRole("button", { name: "Details" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(new URLSearchParams(globalThis.location.search).get("details")).toBe(
      "open"
    );
    expect(globalThis.location.search).toContain("collection=memelab&page=3");
    expect(globalThis.location.hash).toBe("#collected-card-memelab-65");
    expect(mockRouterReplace).not.toHaveBeenCalled();
    rerender(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Hide Details" })
    ).toHaveAttribute("aria-expanded", "true");
    rerender(<></>);
  });

  it("renders the new collected header metrics and season states", async () => {
    const user = userEvent.setup();

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );

    expect(screen.getByText("NextGen")).toBeInTheDocument();
    expect(screen.getByText("x62")).toBeInTheDocument();
    expect(screen.queryByText("Meme Sets")).not.toBeInTheDocument();
    expect(screen.getByText("Memes")).toBeInTheDocument();
    expect(screen.getByText("x3,107")).toBeInTheDocument();
    expect(screen.getByText("unique x465")).toBeInTheDocument();
    expect(screen.getByText("Seasons")).toBeInTheDocument();
    expect(screen.getByText("2/3 started")).toBeInTheDocument();
    expect(screen.getByText("SZN1")).toBeInTheDocument();
    expect(screen.getByText("SZN2")).toBeInTheDocument();
    expect(screen.getByText("Unseized")).toBeInTheDocument();
    expect(screen.getByText("SZN3")).toBeInTheDocument();
    expect(screen.getByText("Set 1 complete")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /szn2/i }));
    expect(screen.getByText("26/39 to set 2")).toBeInTheDocument();
  });

  it("orders summary values before labels and places Details after Seasons", () => {
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData({
          initialCollectedStats: {
            ...collectedStats,
            gradients_balance: 3,
            seasons: collectedStats.seasons.map((season) => ({
              ...season,
              sets_held: 1,
            })),
          },
        })}
      />
    );
    const metrics = screen.getByText("Memes").parentElement!.parentElement!;
    expect(
      Array.from(metrics.children).map((metric) => metric.textContent)
    ).toEqual([
      "x3,107Memes·unique x465",
      "x1Meme Sets",
      "x62NextGen",
      "x3Gradients",
      "x1.76Boost",
    ]);
    const details = screen.getByRole("button", { name: "Details" });
    expect(
      screen.getByText("Seasons").compareDocumentPosition(details) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("formats collected summary metrics and season details with the active locale", () => {
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData({
          initialCollectedStats: {
            ...collectedStats,
            nextgen_balance: 1200,
            memes_balance: 3107,
            unique_memes: 1465,
            boost: 1.76,
            seasons: [
              {
                season: "Season 1",
                total_cards_in_season: 1234,
                sets_held: 0,
                partial_set_unique_cards_held: 1000,
                total_cards_held: 1000,
              },
              {
                season: "Season 2",
                total_cards_in_season: 39,
                sets_held: 1,
                partial_set_unique_cards_held: 0,
                total_cards_held: 39,
              },
            ],
          } as any,
        })}
        locale="de-DE"
      />
    );

    expect(screen.getByText("NextGen")).toBeInTheDocument();
    expect(screen.getByText("x1.200")).toBeInTheDocument();
    expect(screen.getByText("Memes")).toBeInTheDocument();
    expect(screen.getByText("x3.107")).toBeInTheDocument();
    expect(
      screen.getByText(
        t("de-DE", "user.collected.stats.metrics.unique", { value: "1.465" })
      )
    ).toBeInTheDocument();
    expect(screen.getByText("x1,76")).toBeInTheDocument();
    expect(
      screen.getByText(
        t("de-DE", "user.collected.stats.seasonTile.toNextSet", {
          held: "1.000",
          total: "1.234",
          setNumber: 1,
        })
      )
    ).toBeInTheDocument();
  });

  it("uses collection shortcuts for collection-backed metrics and keeps boost informational", async () => {
    const user = userEvent.setup();
    const onCollectionShortcut = jest.fn();

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
        activeCollection={CollectedCollectionType.NEXTGEN}
        onCollectionShortcut={onCollectionShortcut}
      />
    );

    const nextGenButton = screen.getByRole("button", { name: /nextgen/i });

    expect(nextGenButton).toHaveAttribute("aria-pressed", "true");

    await user.click(nextGenButton);

    expect(onCollectionShortcut).toHaveBeenCalledWith(
      CollectedCollectionType.NEXTGEN
    );
    expect(
      screen.queryByRole("button", { name: /boost/i })
    ).not.toBeInTheDocument();
  });

  it("only applies the season shortcut on click while hover still previews details", async () => {
    const user = userEvent.setup();
    const onSeasonShortcut = jest.fn();

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
        activeSeasonNumber={2}
        onSeasonShortcut={onSeasonShortcut}
      />
    );

    const seasonButton = screen.getByRole("button", { name: /szn2/i });

    expect(seasonButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("26/39 to set 2")).toBeInTheDocument();

    await user.hover(seasonButton);

    expect(onSeasonShortcut).not.toHaveBeenCalled();
    expect(screen.getByText("26/39 to set 2")).toBeInTheDocument();

    await user.click(seasonButton);

    expect(onSeasonShortcut).toHaveBeenCalledWith(2);
  });

  it("drops stale preview state when the active season filter changes", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );

    await user.hover(screen.getByRole("button", { name: /szn1/i }));

    expect(screen.getByText("Set 1 complete")).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
          activeSeasonNumber={2}
        />
      </QueryClientProvider>
    );

    expect(screen.getByText("26/39 to set 2")).toBeInTheDocument();
    expect(screen.queryByText("Set 1 complete")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /szn2/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("keeps the filtered season visible in the collapsed desktop row", () => {
    useDesktopSeasonRowCapacityMock.mockReturnValue({
      containerRef: { current: null },
      visibleSeasonCount: 1,
      isDesktopLayout: true,
    });

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
        activeSeasonNumber={2}
      />
    );

    expect(screen.getByRole("button", { name: /szn2/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /szn1/i })
    ).not.toBeInTheDocument();
    expect(screen.getByText("26/39 to set 2")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show 1 more started seasons" })
    ).toBeInTheDocument();
  });

  it("derives Meme Sets as the minimum full-set count across valid seasons", () => {
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData({
          initialCollectedStats: {
            ...collectedStats,
            seasons: [
              {
                season: "Season 1",
                total_cards_in_season: 47,
                sets_held: 1,
                partial_set_unique_cards_held: 0,
                total_cards_held: 748,
              },
              {
                season: "Season 2",
                total_cards_in_season: 39,
                sets_held: 2,
                partial_set_unique_cards_held: 26,
                total_cards_held: 1413,
              },
              {
                season: "Season 3",
                total_cards_in_season: 32,
                sets_held: 1,
                partial_set_unique_cards_held: 5,
                total_cards_held: 242,
              },
            ],
          } as any,
        })}
      />
    );

    expect(screen.getByText("Meme Sets")).toBeInTheDocument();
    expect(screen.getByText("x1")).toBeInTheDocument();
  });

  it("ignores invalid zero seasons in the header and counts", () => {
    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData({
          initialCollectedStats: {
            ...collectedStats,
            seasons: [
              ...collectedStats.seasons,
              {
                season: "Season 0",
                total_cards_in_season: 0,
                sets_held: 0,
                partial_set_unique_cards_held: 0,
                total_cards_held: 0,
              },
            ],
          } as any,
        })}
      />
    );

    expect(screen.queryByText("SZN0")).not.toBeInTheDocument();
    expect(screen.getByText("2/3 started")).toBeInTheDocument();
  });

  it("collapses overflowing started seasons behind a see more control on desktop", async () => {
    const user = userEvent.setup();
    useDesktopSeasonRowCapacityMock.mockReturnValue({
      containerRef: { current: null },
      visibleSeasonCount: 4,
      isDesktopLayout: true,
    });
    const originalInnerWidth = globalThis.innerWidth;
    const originalGetComputedStyle = globalThis.getComputedStyle;
    const clientWidthSpy = jest
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        const isSeasonTile = Object.hasOwn(this.dataset, "seasonTile");
        return isSeasonTile ? 72 : 372;
      });
    const getBoundingClientRectSpy = jest
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const isSeasonTile = Object.hasOwn(this.dataset, "seasonTile");
        const width = isSeasonTile ? 72 : 372;
        return {
          width,
          height: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: 0,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect;
      });
    const getComputedStyleSpy = jest
      .spyOn(globalThis, "getComputedStyle")
      .mockImplementation((element) => {
        const styles = originalGetComputedStyle(element);
        return {
          ...styles,
          columnGap: "12px",
          gap: "12px",
          getPropertyValue: (property: string) => {
            if (property === "column-gap" || property === "gap") {
              return "12px";
            }
            return styles.getPropertyValue(property);
          },
        } as CSSStyleDeclaration;
      });

    Object.defineProperty(globalThis, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });

    try {
      renderWithQueryClient(
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData({
            initialCollectedStats: {
              ...collectedStats,
              seasons: [
                {
                  season: "Season 1",
                  total_cards_in_season: 47,
                  sets_held: 1,
                  partial_set_unique_cards_held: 0,
                  total_cards_held: 748,
                },
                {
                  season: "Season 2",
                  total_cards_in_season: 39,
                  sets_held: 1,
                  partial_set_unique_cards_held: 26,
                  total_cards_held: 1413,
                },
                {
                  season: "Season 3",
                  total_cards_in_season: 32,
                  sets_held: 1,
                  partial_set_unique_cards_held: 0,
                  total_cards_held: 320,
                },
                {
                  season: "Season 4",
                  total_cards_in_season: 33,
                  sets_held: 1,
                  partial_set_unique_cards_held: 5,
                  total_cards_held: 333,
                },
                {
                  season: "Season 5",
                  total_cards_in_season: 34,
                  sets_held: 1,
                  partial_set_unique_cards_held: 9,
                  total_cards_held: 340,
                },
                {
                  season: "Season 6",
                  total_cards_in_season: 35,
                  sets_held: 1,
                  partial_set_unique_cards_held: 12,
                  total_cards_held: 350,
                },
              ],
            } as any,
          })}
        />
      );

      await waitFor(() => {
        expect(
          screen.getByRole("button", {
            name: "Show 2 more started seasons",
          })
        ).toBeInTheDocument();
      });

      const showMoreButton = screen.getByRole("button", {
        name: "Show 2 more started seasons",
      });
      expect(showMoreButton).toHaveTextContent("+2 more");
      expect(showMoreButton).not.toHaveClass("tw-absolute", "tw-right-0");
      expect(showMoreButton.parentElement).toHaveClass(
        "tw-flex",
        "tw-justify-center"
      );
      expect(
        screen.queryByRole("button", {
          name: /szn6/i,
        })
      ).not.toBeInTheDocument();

      expect(showMoreButton).toHaveAttribute(
        "data-profile-action",
        "Show more seasons"
      );

      await user.click(showMoreButton);

      expect(
        screen.getByRole("button", {
          name: /szn6/i,
        })
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
        "data-profile-action",
        "Show fewer seasons"
      );
      expect(
        screen.getByRole("button", {
          name: "Show less",
        })
      ).toBeInTheDocument();
    } finally {
      clientWidthSpy.mockRestore();
      getBoundingClientRectSpy.mockRestore();
      getComputedStyleSpy.mockRestore();
      Object.defineProperty(globalThis, "innerWidth", {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });

  it("keeps profile counts when the custody address changes while details are closed", () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );

    expect(apiMock).not.toHaveBeenCalled();

    rerender(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={"0x0000000000000000000000000000000000000001"}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );

    expect(apiMock).not.toHaveBeenCalled();
    expect(screen.getByText("x62")).toBeInTheDocument();
    expect(screen.getByText("2/3 started")).toBeInTheDocument();
  });

  it("clears the previous collected stats while a different profile fetch is in flight", async () => {
    const nextCollectedStats = {
      ...collectedStats,
      nextgen_balance: 99,
      memes_balance: 99,
      unique_memes: 99,
      seasons: [],
    };
    const nextCollectedStatsDeferred =
      createDeferred<typeof nextCollectedStats>();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    apiMock.mockImplementation(({ endpoint }: { endpoint: string }) => {
      if (endpoint === "collected-stats/another-collector") {
        return nextCollectedStatsDeferred.promise;
      }

      return Promise.resolve({});
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );

    expect(screen.getByText("x62")).toBeInTheDocument();
    expect(screen.getByText("2/3 started")).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={{
            ...profile,
            handle: "another-collector",
            consolidation_key: "another-key",
          }}
          activeAddress={"0x0000000000000000000000000000000000000001"}
          initialStatsData={buildInitialStatsData({
            initialCollectedStats: undefined,
          })}
        />
      </QueryClientProvider>
    );

    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("x62")).not.toBeInTheDocument();
    expect(screen.queryByText("2/3 started")).not.toBeInTheDocument();

    nextCollectedStatsDeferred.resolve(nextCollectedStats);

    await waitFor(() => expect(screen.getAllByText("x99")).toHaveLength(2));
  });

  it("starts legacy stats fetches only when details are opened", async () => {
    const user = userEvent.setup();

    const { container } = renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
        locale="de-DE"
      />
    );

    expect(apiMock).not.toHaveBeenCalled();

    expect(
      getCollectedClick(
        container,
        screen.getByRole("link", { name: t("de-DE", "collect.entry.complete") })
      )
    ).toEqual({ section: "Collection summary", action: "Complete my set" });
    expect(
      getCollectedClick(
        container,
        screen.getByRole("link", { name: t("de-DE", "collect.entry.manage") })
      )
    ).toEqual({ section: "Collection summary", action: "Manage orders" });

    const detailsButton = screen.getByRole("button", {
      name: t("de-DE", "user.collected.stats.details.show"),
    });
    expect(detailsButton).toHaveAttribute("data-profile-action", "Details");
    await user.click(detailsButton);
    expect(detailsButton).toHaveAttribute(
      "data-profile-action",
      "Hide details"
    );

    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(4));

    const endpoints = apiMock.mock.calls.map((call) => call[0].endpoint);
    expect(endpoints).toEqual([
      "new_memes_seasons",
      "tdh/consolidation/key",
      "owners-balances/consolidation/key",
      "owners-balances/consolidation/key/memes",
    ]);
    expect(await screen.findByTestId("details")).toHaveAttribute(
      "data-locale",
      "de-DE"
    );
  });

  it("keeps single-wallet balance details when the consolidation key is missing", async () => {
    const user = userEvent.setup();
    apiMock.mockResolvedValueOnce([{ id: 1 }]);
    apiMock.mockResolvedValueOnce({ total_balance: 1 });
    apiMock.mockResolvedValueOnce([{ season: 1 }]);

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={{ ...profile, consolidation_key: "" }}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );

    await user.click(screen.getByRole("button", { name: "Details" }));

    const details = await screen.findByTestId("details");
    expect(details).toHaveAttribute("data-has-tdh", "false");
    expect(details).toHaveAttribute("data-has-owner-balance", "true");
    expect(details).toHaveAttribute("data-balance-memes", "1");
    expect(apiMock.mock.calls.map(([request]) => request.endpoint)).toEqual([
      "new_memes_seasons",
      "owners-balances/wallet/0x1",
      "owners-balances/wallet/0x1/memes",
    ]);
  });

  it("uses source-locale copy when stats details are unavailable", async () => {
    const user = userEvent.setup();

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={
          {
            handle: "",
            wallets: [],
            consolidation_key: "",
          } as any
        }
        activeAddress={null}
        initialStatsData={buildInitialStatsData({
          initialCollectedStats: undefined,
        })}
      />
    );

    await user.click(screen.getByRole("button", { name: "Details" }));

    expect(
      screen.getByText("Stats are unavailable for this profile.")
    ).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalled();
  });

  it("keeps Details closed on return without losing activity filters or pages", async () => {
    const user = userEvent.setup();
    nativeReplaceState(
      null,
      "",
      "/punk6529/collected?activity=wallet-activity&wallet-activity=mint&wallet-activity-page=2&page=3"
    );
    useSearchParamsMock.mockReturnValue(
      new URLSearchParams(
        "activity=wallet-activity&wallet-activity=mint&wallet-activity-page=2&page=3"
      )
    );
    const ui = (
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
      />
    );
    const result = renderWithQueryClient(ui);
    await user.click(screen.getByRole("button", { name: "Hide Details" }));
    expect(mockReplace).toHaveBeenCalledWith(
      "/punk6529/collected?activity=wallet-activity&wallet-activity=mint&wallet-activity-page=2&page=3&details=closed"
    );
    result.unmount();
    renderWithQueryClient(ui);
    expect(screen.getByRole("button", { name: "Details" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    expect(screen.queryByTestId("details")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(mockReplace.mock.lastCall?.[0]).toContain("details=open");
    expect(mockReplace.mock.lastCall?.[0]).toContain("wallet-activity-page=2");
  });

  it("starts with details open when an activity query param is present", async () => {
    useSearchParamsMock.mockReturnValue({
      get: (key: string) => (key === "activity" ? "distributions" : null),
    });

    renderWithQueryClient(
      <UserPageCollectedStats
        profile={profile}
        activeAddress={null}
        initialStatsData={buildInitialStatsData()}
        locale="de-DE"
      />
    );

    await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(4));

    expect(
      screen.getByRole("button", {
        name: t("de-DE", "user.collected.stats.details.hide"),
      })
    ).toBeInTheDocument();
    expect(await screen.findByTestId("details")).toHaveAttribute(
      "data-locale",
      "de-DE"
    );
  });

  it("uses non-undefined fallbacks when detail stats fetches fail", async () => {
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    apiMock.mockRejectedValue(new Error("Network request failed"));
    useSearchParamsMock.mockReturnValue({
      get: (key: string) => (key === "activity" ? "tdh-history" : null),
    });

    try {
      renderWithQueryClient(
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      );

      await waitFor(() => expect(apiMock).toHaveBeenCalledTimes(4));

      expect(await screen.findByTestId("details")).toHaveAttribute(
        "data-seasons",
        "0"
      );
      expect(screen.getByTestId("details")).toHaveAttribute(
        "data-has-tdh",
        "false"
      );
      expect(screen.getByTestId("details")).toHaveAttribute(
        "data-has-owner-balance",
        "false"
      );
      expect(screen.getByTestId("details")).toHaveAttribute(
        "data-balance-memes",
        "0"
      );
      expect(consoleErrorSpy.mock.calls.join("\n")).not.toContain(
        "Query data cannot be undefined"
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("keeps profile set and TDH details when the custody wallet changes", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    apiMock.mockImplementation(({ endpoint }: { endpoint: string }) => {
      switch (endpoint) {
        case "new_memes_seasons":
          return Promise.resolve([{ id: 1 }]);
        case "tdh/consolidation/key":
          return Promise.resolve({ score: 1 });
        case "owners-balances/consolidation/key":
          return Promise.resolve({ total: 1 });
        case "owners-balances/consolidation/key/memes":
          return Promise.resolve([{ id: 1 }]);
        default:
          return Promise.resolve({});
      }
    });

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={null}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );

    mockReplace.mockImplementation((href: string) => {
      useSearchParamsMock.mockReturnValue(
        new URL(href, "https://6529.io").searchParams
      );
      rerender(
        <QueryClientProvider client={queryClient}>
          <UserPageCollectedStats
            profile={profile}
            activeAddress={null}
            initialStatsData={buildInitialStatsData()}
          />
        </QueryClientProvider>
      );
    });
    await user.click(screen.getByRole("button", { name: "Details" }));

    await waitFor(() =>
      expect(screen.getByTestId("details")).toHaveAttribute(
        "data-has-tdh",
        "true"
      )
    );
    expect(screen.getByTestId("details")).toHaveAttribute(
      "data-has-owner-balance",
      "true"
    );
    expect(screen.getByTestId("details")).toHaveAttribute(
      "data-balance-memes",
      "1"
    );

    rerender(
      <QueryClientProvider client={queryClient}>
        <UserPageCollectedStats
          profile={profile}
          activeAddress={"0x0000000000000000000000000000000000000001"}
          initialStatsData={buildInitialStatsData()}
        />
      </QueryClientProvider>
    );

    expect(screen.getByTestId("details")).toHaveAttribute(
      "data-has-tdh",
      "true"
    );
    expect(screen.getByTestId("details")).toHaveAttribute(
      "data-has-owner-balance",
      "true"
    );
    expect(screen.getByTestId("details")).toHaveAttribute(
      "data-balance-memes",
      "1"
    );

    expect(apiMock).toHaveBeenCalledTimes(4);
    expect(
      apiMock.mock.calls.every(
        ([request]) => !request.endpoint.includes("wallet/")
      )
    ).toBe(true);
  });
});
