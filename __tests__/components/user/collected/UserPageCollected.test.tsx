import { buildCollectedCardHref } from "@/helpers/profile-collected-navigation";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { t } from "@/i18n/messages";
import { TransferProvider } from "@/components/nft-transfer/TransferState";
import UserPageCollected from "@/components/user/collected/UserPageCollected";
import { CollectedCollectionType, CollectionSort } from "@/entities/IProfile";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  usePathname: jest.fn(),
  useSearchParams: jest.fn(),
  useParams: jest.fn(),
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn(),
  keepPreviousData: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const mockTrackAction = jest.fn();
jest.mock("@/components/user/collected/useCollectedTracking", () => ({
  useCollectedTracking: () => ({
    rootRef: { current: null },
    onClickCapture: jest.fn(),
    trackAction: mockTrackAction,
  }),
}));

jest.mock(
  "@/components/user/collected/filters/UserPageCollectedFilters",
  () =>
    function MockFilters(props: any) {
      return (
        <div data-testid="filters" data-collection={props.filters.collection}>
          <button
            data-testid="filters-set-szn"
            onClick={() => props.setSzn?.({ id: 2 })}
          >
            Set season
          </button>
          <button
            data-testid="filters-set-sort"
            onClick={() => props.setSortBy?.(CollectionSort.RANK)}
          >
            Set sort
          </button>
          <button
            data-testid="filters-set-memes"
            onClick={() => props.setCollection?.(CollectedCollectionType.MEMES)}
          >
            Set The Memes
          </button>
        </div>
      );
    }
);

const mockUserPageCollectedCards = jest.fn((props: any) => (
  <div
    data-testid="cards"
    data-cards-count={props.cards.length}
    data-total-pages={props.totalPages}
    data-page={props.page}
    data-show-data-row={props.showDataRow}
    data-locale={props.locale}
    data-return-to={props.returnTo}
  >
    <ul aria-label="Collected cards" tabIndex={-1}>
      <li>
        <a
          href={buildCollectedCardHref({
            tokenPath: "/the-memes/1",
            tokenId: 1,
            collection: CollectedCollectionType.MEMES,
            returnTo: props.returnTo,
          })}
        >
          Artwork
        </a>
      </li>
    </ul>
  </div>
));

jest.mock("@/components/user/collected/cards/UserPageCollectedCards", () => ({
  __esModule: true,
  default: (props: any) => mockUserPageCollectedCards(props),
}));

const mockUserPageCollectedNetworkCards = jest.fn((props: any) => (
  <div
    data-testid="network-cards"
    data-cards-count={props.cards.length}
    data-locale={props.locale}
  >
    <ul aria-label="Collected network cards" tabIndex={-1} />
  </div>
));

jest.mock(
  "@/components/user/collected/cards/UserPageCollectedNetworkCards",
  () => ({
    __esModule: true,
    default: (props: any) => mockUserPageCollectedNetworkCards(props),
  })
);

jest.mock(
  "@/components/user/collected/UserPageCollectedFirstLoading",
  () =>
    function MockLoading() {
      return <div data-testid="loading" />;
    }
);

const mockUserPageCollectedStats = jest.fn((props: any) => (
  <div
    data-testid="stats-summary"
    data-active-collection={String(props.activeCollection ?? "")}
    data-active-season-number={String(props.activeSeasonNumber ?? "")}
    data-locale={props.locale}
  >
    <button
      data-testid="stats-collection-shortcut"
      onClick={() =>
        props.onCollectionShortcut?.(CollectedCollectionType.NEXTGEN)
      }
    >
      NextGen shortcut
    </button>
    <button
      data-testid="stats-season-shortcut"
      onClick={() => props.onSeasonShortcut?.(2)}
    >
      SZN2 shortcut
    </button>
  </div>
));

jest.mock("@/components/user/collected/UserPageCollectedStats", () => ({
  __esModule: true,
  default: (props: any) => mockUserPageCollectedStats(props),
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({ address: "0x123" })),
}));

const renderWithTransferProvider = (component: React.ReactNode) => {
  return render(<TransferProvider>{component}</TransferProvider>);
};

describe("UserPageCollected", () => {
  const useRouterMock = useRouter as jest.Mock;
  const usePathnameMock = usePathname as jest.Mock;
  const useSearchParamsMock = useSearchParams as jest.Mock;
  const useParamsMock = useParams as jest.Mock;
  const useQueryMock = useQuery as jest.Mock;
  const commonApiFetchMock = commonApiFetch as jest.Mock;

  // Reusable router mocks (Next App Router)
  const routerReplace = jest.fn();
  const routerPush = jest.fn();

  const mockProfile = {
    handle: "testuser",
    wallet: "0x123",
  } as any;

  // Provide entries() so URLSearchParams(Array.from(searchParams.entries())) patterns work in code/tests
  const mockSearchParams = {
    get: jest.fn(),
    toString: jest.fn(() => ""),
    entries: jest.fn(() => [].values()),
  };
  const getLastPushParams = () => {
    const path = routerPush.mock.calls.at(-1)?.[0] as string | undefined;
    const query = path?.split("?")[1] ?? "";
    return new URLSearchParams(query);
  };
  const getLatestProfileCollectedQueryOptions = () =>
    [...useQueryMock.mock.calls]
      .reverse()
      .map((call) => call[0])
      .find((options) => options.queryKey?.[0] === "PROFILE_COLLECTED");

  beforeEach(() => {
    useParamsMock.mockReturnValue({ user: "testuser" });
    usePathnameMock.mockReturnValue("/testuser/collected");
    useSearchParamsMock.mockReturnValue(mockSearchParams);
    mockSearchParams.get.mockReturnValue(null);
    mockSearchParams.toString.mockReturnValue("");

    // Provide router with replace/push so component calls during mount don't crash
    useRouterMock.mockReturnValue({
      replace: routerReplace,
      push: routerPush,
    });

    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: false,
      data: {
        data: [],
        count: 0,
        page: 1,
      },
    });
    commonApiFetchMock.mockResolvedValue({
      data: [],
      count: 0,
      page: 1,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
    routerReplace.mockReset();
    routerPush.mockReset();
  });

  it.each([false, true])(
    "moves to the requested page only after its data loads (network=%s)",
    async (network) => {
      const scroll = jest.fn();
      const originalScroll = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = scroll;
      let query = new URLSearchParams(
        network ? "collection=network" : "collection=memes"
      );
      useSearchParamsMock.mockImplementation(() => query);
      let result = {
        isFetching: false,
        isLoading: false,
        isSuccess: true,
        isPlaceholderData: false,
        data: { data: [{ token_id: 1 }], count: 96, page: 1, next: true },
      };
      useQueryMock.mockImplementation(() => result);
      const view = renderWithTransferProvider(
        <UserPageCollected profile={mockProfile} />
      );
      const rerender = () =>
        view.rerender(
          <TransferProvider>
            <UserPageCollected profile={mockProfile} />
          </TransferProvider>
        );
      const list = screen.getByRole("list", {
        name: network ? "Collected network cards" : "Collected cards",
      });
      const cardsMock = network
        ? mockUserPageCollectedNetworkCards
        : mockUserPageCollectedCards;
      expect(scroll).not.toHaveBeenCalled();
      await act(async () => {
        await cardsMock.mock.lastCall?.[0].setPage(2);
      });
      expect(scroll).not.toHaveBeenCalled();
      query = getLastPushParams();
      rerender();
      expect(scroll).not.toHaveBeenCalled();
      result = { ...result, isFetching: true, isPlaceholderData: true };
      rerender();
      expect(scroll).not.toHaveBeenCalled();
      result = {
        ...result,
        isFetching: false,
        isPlaceholderData: false,
        data: { ...result.data, page: 2 },
      };
      rerender();
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(
        network ? list : screen.getByRole("link", { name: "Artwork" })
      ).toHaveFocus();
      expect(scroll).toHaveBeenCalledWith({ block: "start" });
      query = new URLSearchParams(
        network ? "collection=network" : "collection=memes"
      );
      rerender();
      expect(scroll).toHaveBeenCalledTimes(1);
      Element.prototype.scrollIntoView = originalScroll;
    }
  );

  it.each([false, true])(
    "clears empty-result filters within the current view (network=%s)",
    async (network) => {
      useSearchParamsMock.mockReturnValue(
        new URLSearchParams(
          `collection=${network ? "network&subcollection=0xabc" : "memes&szn=2&seized=seized"}&address=0x123&sort-direction=asc&details=open&activity=distributions&distribution-page=2&locale=fr-FR`
        )
      );
      useQueryMock.mockReturnValue({
        isSuccess: true,
        isFetching: false,
        isLoading: false,
        isPlaceholderData: false,
        data: { data: [], count: 0, page: 1, next: false },
      });
      renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
      expect(screen.getByRole("status")).toHaveTextContent(
        t("fr-FR", "user.collected.empty.filtered")
      );
      await userEvent.click(
        screen.getByRole("button", {
          name: t("fr-FR", "user.collected.empty.clearFilters"),
        })
      );
      const query = getLastPushParams();
      expect(query.get("collection")).toBe(network ? "network" : null);
      for (const key of ["address", "subcollection", "szn", "seized", "page"])
        expect(query.has(key)).toBe(false);
      // Network has no sort options, so its canonical URL drops sort params.
      expect(query.get("sort-direction")).toBe(network ? null : "asc");
      expect(query.get("details")).toBe("open");
      expect(query.get("activity")).toBe("distributions");
      expect(query.get("distribution-page")).toBe("2");
      expect(query.get("locale")).toBe("fr-FR");
      expect(routerReplace).not.toHaveBeenCalled();
    }
  );

  it.each([
    "",
    "collection=network",
    "collection=network&page=99",
    "sort-direction=asc",
  ])(
    "does not offer recovery buttons for unfiltered empty holdings: %s",
    (query) => {
      const searchParams = new URLSearchParams(query);
      useSearchParamsMock.mockReturnValue(searchParams);
      useQueryMock.mockReturnValue({
        isSuccess: true,
        isFetching: false,
        isLoading: false,
        isPlaceholderData: false,
        data: {
          data: [],
          count: 0,
          page: Number(searchParams.get("page") ?? 1),
          next: false,
        },
      });
      renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
      expect(screen.getByRole("status")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Clear filters|Go to page 1/ })
      ).toBeNull();
    }
  );

  it.each([
    { isSuccess: false, isPlaceholderData: false },
    { isSuccess: true, isPlaceholderData: true },
  ])(
    "does not classify failed or placeholder data as empty filter results: %o",
    (state) => {
      useSearchParamsMock.mockReturnValue(
        new URLSearchParams("collection=network&subcollection=0xabc&page=2")
      );
      useQueryMock.mockReturnValue({
        ...state,
        isFetching: false,
        isLoading: false,
        data: { data: [], page: 2, next: false },
      });
      renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
      expect(
        screen.queryByRole("button", { name: /Clear filters|Go to page 1/ })
      ).toBeNull();
    }
  );

  it("focuses the status after clearing a genuinely empty collection without trapping keyboard navigation", async () => {
    const scroll = jest.fn();
    const originalScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scroll;
    let query = new URLSearchParams("collection=gradients");
    useSearchParamsMock.mockImplementation(() => query);
    useQueryMock.mockReturnValue({
      isSuccess: true,
      isFetching: false,
      isLoading: false,
      isPlaceholderData: false,
      data: { data: [], count: 0, page: 1 },
    });
    const view = renderWithTransferProvider(
      <UserPageCollected profile={mockProfile} />
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Clear filters" })
    );
    query = getLastPushParams();
    view.rerender(
      <TransferProvider>
        <UserPageCollected profile={mockProfile} />
      </TransferProvider>
    );
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("No cards to display");
    expect(scroll).toHaveBeenCalledTimes(1);
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Set The Memes" })).toHaveFocus();
    Element.prototype.scrollIntoView = originalScroll;
  });

  it.each([
    ["fr-FR", "fr-FR"],
    [null, "en-US"],
    ["unsupported-LC", "en-US"],
  ])(
    "declares the route locale %s as the language of the collected content",
    (routeLocale, lang) => {
      mockSearchParams.get.mockImplementation((key: string) =>
        key === "locale" ? routeLocale : null
      );

      renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

      expect(
        screen.getByTestId("stats-collection-shortcut").closest("[lang]")
      ).toHaveAttribute("lang", lang);
    }
  );

  it("keeps saved language choices out of card links", () => {
    setLanguagePreference("fr-FR");
    try {
      renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
      const link = screen.getByRole("link", { name: "Artwork" });
      const params = new URLSearchParams({
        returnTo: "/testuser/collected#collected-card-memes-1",
      });
      expect(link.closest("[lang]")).toHaveAttribute("lang", "fr-FR");
      expect(link).toHaveAttribute("href", `/the-memes/1?${params.toString()}`);

      act(() => setLanguagePreference("ja-JP"));
      expect(screen.getByTestId("cards")).toHaveAttribute(
        "data-locale",
        "ja-JP"
      );
      expect(link).toHaveAttribute("href", `/the-memes/1?${params.toString()}`);
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("shows loading state initially", () => {
    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: true,
      data: undefined,
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("loading")).toBeInTheDocument();
  });

  it("renders filters and cards when data loaded", () => {
    const mockData = {
      data: [
        { token_id: 1, collection: CollectedCollectionType.MEMES },
        { token_id: 2, collection: CollectedCollectionType.MEMES },
      ],
      count: 50,
      page: 1,
    };

    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: false,
      data: mockData,
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(screen.getByTestId("stats-summary")).toBeInTheDocument();
    expect(screen.getByTestId("filters")).toBeInTheDocument();
    expect(screen.getByTestId("cards")).toBeInTheDocument();
    expect(screen.getByTestId("cards")).toHaveAttribute(
      "data-cards-count",
      "2"
    );
  });

  it("handles collection filter from search params", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "memes";
      return null;
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(screen.getByTestId("filters")).toHaveAttribute(
      "data-collection",
      "MEMES"
    );
  });

  it("handles seized filter from search params", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "seized") return "seized";
      return null;
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("filters")).toBeInTheDocument();
  });

  it("handles season filter from search params", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "memes";
      if (key === "szn") return "1";
      return null;
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("filters")).toBeInTheDocument();
  });

  it("handles sorting parameters from search params", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "sort-by") return "token_id";
      if (key === "sort-direction") return "asc";
      return null;
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("filters")).toBeInTheDocument();
  });

  it("handles pagination from search params", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "page") return "2";
      return null;
    });

    const mockData = {
      data: [],
      count: 50,
      page: 2,
    };

    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: false,
      data: mockData,
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("cards")).toHaveAttribute("data-page", "2");
  });

  it("shows data row for collections that support it", () => {
    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("cards")).toHaveAttribute(
      "data-show-data-row",
      "true"
    );
  });

  it("hides data row for collections that disable it", () => {
    mockSearchParams.get.mockImplementation((k: string) =>
      k === "collection" ? "memelab" : null
    );
    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    expect(screen.getByTestId("cards")).toHaveAttribute(
      "data-show-data-row",
      "false"
    );
  });

  it("calculates total pages correctly from data count", async () => {
    const mockData = {
      data: [],
      count: 50,
      page: 1,
    };

    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: false,
      data: mockData,
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await waitFor(() => {
      expect(screen.getByTestId("cards")).toHaveAttribute(
        "data-total-pages",
        "3"
      );
    });
  });

  it("uses profile handle when no address filter provided", () => {
    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryFn: expect.any(Function),
        queryKey: expect.arrayContaining([
          "PROFILE_COLLECTED",
          expect.objectContaining({
            handleOrWallet: "testuser",
            accountForConsolidations: true,
          }),
        ]),
      })
    );
  });

  it("uses address when address filter provided", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "address") return "0xabc123";
      return null;
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: expect.arrayContaining([
          "PROFILE_COLLECTED",
          expect.objectContaining({
            handleOrWallet: "0xabc123",
            accountForConsolidations: false,
          }),
        ]),
      })
    );
  });

  it("applies collection shortcuts through the existing url filter flow", async () => {
    const user = userEvent.setup();

    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "network";
      if (key === "locale") return "DE-de";
      if (key === "sort-by") return "xtdh";
      if (key === "sort-direction") return "desc";
      return null;
    });
    mockSearchParams.toString.mockReturnValue(
      "collection=network&locale=DE-de&sort-by=xtdh&sort-direction=desc"
    );

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    routerPush.mockClear();

    await user.click(screen.getByTestId("stats-collection-shortcut"));

    const path = routerPush.mock.calls[0]?.[0] as string | undefined;
    const params = new URLSearchParams(path?.split("?")[1] ?? "");

    expect(params.get("collection")).toBe("nextgen");
    expect(params.get("locale")).toBe("DE-de");
    expect(params.get("page")).toBeNull();
    expect(params.get("seized")).toBeNull();
    expect(params.get("szn")).toBeNull();
    expect(params.get("subcollection")).toBeNull();
    expect(params.get("sort-by")).toBeNull();
    expect(params.get("sort-direction")).toBeNull();
    expect(mockTrackAction).toHaveBeenCalledWith(
      "Collection summary",
      "Change collection"
    );
  });

  it("adds each user-selected collection filter to browser history", async () => {
    const user = userEvent.setup();

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-collection-shortcut"));
    await user.click(screen.getByTestId("filters-set-memes"));

    expect(routerPush).toHaveBeenNthCalledWith(
      1,
      "/testuser/collected?collection=nextgen",
      { scroll: false }
    );
    expect(routerPush).toHaveBeenNthCalledWith(
      2,
      "/testuser/collected?collection=memes&seized=seized",
      { scroll: false }
    );
    expect(routerReplace).not.toHaveBeenCalled();
    expect(mockTrackAction.mock.calls).toEqual([
      ["Collection summary", "Change collection"],
      ["Filters", "Change collection"],
    ]);
  });

  it("replaces automatic invalid-page corrections", async () => {
    mockSearchParams.get.mockImplementation((key: string) =>
      key === "page" ? "3" : null
    );
    mockSearchParams.toString.mockReturnValue("page=3");

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await waitFor(() => {
      expect(routerReplace).toHaveBeenCalledWith("/testuser/collected", {
        scroll: false,
      });
    });
    expect(routerPush).not.toHaveBeenCalled();
    expect(mockTrackAction).not.toHaveBeenCalled();
  });

  it("replaces automatic overflow-page corrections", async () => {
    mockSearchParams.get.mockImplementation((key: string) =>
      key === "page" ? "5" : null
    );
    mockSearchParams.toString.mockReturnValue("page=5");
    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: false,
      data: {
        data: [],
        count: 60,
        page: 5,
      },
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await waitFor(() => {
      expect(routerReplace).toHaveBeenCalledWith("/testuser/collected?page=3", {
        scroll: false,
      });
    });
    expect(routerPush).not.toHaveBeenCalled();
    expect(mockTrackAction).not.toHaveBeenCalled();
  });

  it("applies season shortcuts through the existing url filter flow", async () => {
    const user = userEvent.setup();

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-season-shortcut"));

    const params = getLastPushParams();

    expect(params.get("collection")).toBe("memes");
    expect(params.get("page")).toBeNull();
    expect(params.get("seized")).toBe("seized");
    expect(params.get("szn")).toBe("2");
    expect(params.get("subcollection")).toBeNull();
    expect(params.get("sort-by")).toBeNull();
    expect(params.get("sort-direction")).toBeNull();
  });

  it("clears the collection shortcut when the same metric is clicked again", async () => {
    const user = userEvent.setup();

    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "nextgen";
      if (key === "seized") return "seized";
      return null;
    });
    mockSearchParams.toString.mockReturnValue(
      "collection=nextgen&seized=seized"
    );

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-collection-shortcut"));

    const params = getLastPushParams();

    expect(params.get("collection")).toBeNull();
    expect(params.get("szn")).toBeNull();
    expect(params.get("page")).toBeNull();
    expect(routerPush).toHaveBeenLastCalledWith("/testuser/collected", {
      scroll: false,
    });
  });

  it("clears the season shortcut when the same season is clicked again", async () => {
    const user = userEvent.setup();

    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "memes";
      if (key === "szn") return "2";
      if (key === "seized") return "seized";
      return null;
    });
    mockSearchParams.toString.mockReturnValue(
      "collection=memes&szn=2&seized=seized"
    );

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-season-shortcut"));

    const params = getLastPushParams();

    expect(params.get("collection")).toBeNull();
    expect(params.get("szn")).toBeNull();
    expect(params.get("page")).toBeNull();
    expect(routerPush).toHaveBeenLastCalledWith("/testuser/collected", {
      scroll: false,
    });
  });

  it("loads network tokens without a sort", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "network";
      return null;
    });
    mockSearchParams.toString.mockReturnValue("collection=network");

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["XTDH_TOKENS", "testuser", 1, 24, null],
      })
    );
  });

  it("drops legacy xTDH sort params from network urls", async () => {
    const user = userEvent.setup();
    useSearchParamsMock.mockReturnValue(
      new URLSearchParams(
        "collection=network&sort-by=xtdh_day&sort-direction=asc&page=2"
      )
    );

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    routerPush.mockClear();

    await user.click(screen.getByTestId("filters-set-szn"));

    const params = getLastPushParams();
    expect(params.get("collection")).toBe("network");
    expect(params.get("sort-by")).toBeNull();
    expect(params.get("sort-direction")).toBeNull();
  });

  it("passes normalized locale search params to network cards", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "network";
      if (key === "locale") return "DE-de";
      return null;
    });
    mockSearchParams.toString.mockReturnValue(
      "collection=network&locale=DE-de"
    );

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(screen.getByTestId("network-cards")).toHaveAttribute(
      "data-locale",
      "de-DE"
    );
    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-locale",
      "de-DE"
    );
    expect(mockUserPageCollectedNetworkCards).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "de-DE" })
    );
    expect(mockUserPageCollectedStats).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "de-DE" })
    );
  });

  it("passes normalized locale search params to regular cards", () => {
    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "locale") return "DE-de";
      return null;
    });
    mockSearchParams.toString.mockReturnValue("locale=DE-de");

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(screen.getByTestId("cards")).toHaveAttribute("data-locale", "de-DE");
    expect(screen.getByTestId("cards")).toHaveAttribute(
      "data-return-to",
      "/testuser/collected?locale=DE-de"
    );
    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-locale",
      "de-DE"
    );
    expect(mockUserPageCollectedCards).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "de-DE" })
    );
    expect(mockUserPageCollectedStats).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "de-DE" })
    );
  });

  it("updates collection shortcut state immediately and clears a staged season", async () => {
    const user = userEvent.setup();

    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "memes";
      return null;
    });
    mockSearchParams.toString.mockReturnValue("collection=memes");

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("filters-set-szn"));

    await waitFor(() => {
      expect(screen.getByTestId("stats-summary")).toHaveAttribute(
        "data-active-season-number",
        "2"
      );
    });

    await user.click(screen.getByTestId("stats-collection-shortcut"));

    expect(screen.getByTestId("filters")).toHaveAttribute(
      "data-collection",
      "NEXTGEN"
    );
    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-active-collection",
      "NEXTGEN"
    );
    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-active-season-number",
      ""
    );
  });

  it("clears a matching season shortcut when the season is only staged locally", async () => {
    const user = userEvent.setup();

    mockSearchParams.get.mockImplementation((key: string) => {
      if (key === "collection") return "memes";
      return null;
    });
    mockSearchParams.toString.mockReturnValue("collection=memes");

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("filters-set-szn"));

    await waitFor(() => {
      expect(screen.getByTestId("stats-summary")).toHaveAttribute(
        "data-active-season-number",
        "2"
      );
    });

    await user.click(screen.getByTestId("stats-season-shortcut"));

    expect(screen.getByTestId("filters")).not.toHaveAttribute(
      "data-collection"
    );
    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-active-collection",
      ""
    );
    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-active-season-number",
      ""
    );
    expect(routerPush).toHaveBeenLastCalledWith("/testuser/collected", {
      scroll: false,
    });
  });

  it("uses the effective season id in the collected query immediately after a season shortcut click", async () => {
    const user = userEvent.setup();

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-season-shortcut"));

    const collectedQueryOptions = getLatestProfileCollectedQueryOptions();

    expect(collectedQueryOptions).toBeDefined();

    await collectedQueryOptions?.queryFn();

    expect(commonApiFetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        endpoint: "profiles/testuser/collected",
        params: expect.objectContaining({
          collection: "MEMES",
          seized: "SEIZED",
          szn: "2",
        }),
      })
    );
  });

  it("does not clear a season shortcut when empty results are already on page 1", async () => {
    const user = userEvent.setup();

    useQueryMock.mockReturnValue({
      isFetching: false,
      isLoading: false,
      data: {
        data: [],
        count: 0,
        page: 1,
      },
    });

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);
    routerPush.mockClear();

    await user.click(screen.getByTestId("stats-season-shortcut"));

    await waitFor(() => {
      expect(routerPush).toHaveBeenCalledTimes(1);
    });

    const params = getLastPushParams();

    expect(params.get("collection")).toBe("memes");
    expect(params.get("szn")).toBe("2");
  });

  it("preserves the season shortcut when the season dropdown syncs afterward", async () => {
    const user = userEvent.setup();

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-season-shortcut"));
    await user.click(screen.getByTestId("filters-set-szn"));

    const params = getLastPushParams();

    expect(params.get("collection")).toBe("memes");
    expect(params.get("szn")).toBe("2");
  });

  it("preserves the local collection and season when another filter changes before the url sync catches up", async () => {
    const user = userEvent.setup();

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    await user.click(screen.getByTestId("stats-season-shortcut"));
    await user.click(screen.getByTestId("filters-set-sort"));

    const params = getLastPushParams();

    expect(params.get("collection")).toBe("memes");
    expect(params.get("szn")).toBe("2");
    expect(params.get("sort-by")).toBe("rank");
  });

  it("passes the optimistic season selection to the stats summary", async () => {
    const user = userEvent.setup();

    renderWithTransferProvider(<UserPageCollected profile={mockProfile} />);

    expect(screen.getByTestId("stats-summary")).toHaveAttribute(
      "data-active-season-number",
      ""
    );

    await user.click(screen.getByTestId("filters-set-szn"));

    await waitFor(() =>
      expect(screen.getByTestId("stats-summary")).toHaveAttribute(
        "data-active-season-number",
        "2"
      )
    );
  });
});
