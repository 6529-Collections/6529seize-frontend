jest.mock("@/contexts/EmojiContext", () => ({
  useEmoji: () => ({
    findCustomEmoji: () => null,
    findNativeEmoji: () => null,
    loadEmojiData: jest.fn(() => Promise.resolve()),
  }),
}));

import HeaderSearchModal from "@/components/header/header-search/HeaderSearchModal";
import type {
  HeaderSearchModalItemType,
  HeaderSearchWave,
} from "@/components/header/header-search/HeaderSearchModalItem";
import type { SidebarSection } from "@/components/navigation/navTypes";
import * as dictionaries from "@/i18n/localeDictionaries";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiWave } from "@/generated/models/ApiWave";
import { commonApiFetch } from "@/services/api/common-api";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { DEFAULT_DROP_FORGE_PERMISSIONS } from "../../helpers/dropForgePermissions";

let clickAwayCb: () => void;
let escapeCb: () => void;
let autoFlushDebounce = true;
let pendingDebounce: (() => void) | null = null;

const useQueryMock = jest.fn();
const mockUseWaveDropsSearch = jest.fn();
jest.mock("@/hooks/useWaveDropsSearch", () => ({
  useWaveDropsSearch: (...args: unknown[]) => mockUseWaveDropsSearch(...args),
}));
jest.mock("@/hooks/useDebouncedValue", () => ({
  useDebouncedValue: (value: unknown) => value,
}));
const useRouter = jest.fn();
const usePathname = jest.fn();
const useSearchParams = jest.fn();
const useLocalPreference = jest.fn();
const mockUseDeviceInfo = jest.fn();
const useAppWalletsMock = jest.fn();
const useCookieConsentMock = jest.fn();
const useSidebarSectionsMock = jest.fn();
const capacitorMock = jest.fn();
const useDropForgePermissionsMock = jest.fn();
const mockUseMyStreamOptional = jest.fn();
const useAuthMock = jest.fn();
const useSeizeConnectMock = jest.fn();
type HeaderSearchModalItemProps = {
  readonly isSelected: boolean;
  readonly optionId?: string | undefined;
  readonly searchValue: string;
  readonly content: HeaderSearchModalItemType;
  readonly onHover: (state: boolean) => void;
  readonly onClose: () => void;
  readonly onWaveSelect?: ((wave: HeaderSearchWave) => void) | undefined;
};
const mockHeaderSearchModalItem = jest.fn(
  (props: HeaderSearchModalItemProps) => {
    const page =
      (props.content as { readonly type?: unknown }).type === "PAGE"
        ? (props.content as {
            readonly title: string;
            readonly href: string;
          })
        : null;

    return (
      <div id={props.optionId} data-testid="item">
        {page && <a href={page.href}>{page.title}</a>}
        {JSON.stringify(props)}
      </div>
    );
  }
);
const originalScrollIntoView = Element.prototype.scrollIntoView;
const originalHtmlScrollIntoView = HTMLElement.prototype.scrollIntoView;

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
  HTMLElement.prototype.scrollIntoView = jest.fn();
});

afterAll(() => {
  Element.prototype.scrollIntoView = originalScrollIntoView;
  HTMLElement.prototype.scrollIntoView = originalHtmlScrollIntoView;
});

jest.mock("react-use", () => {
  return {
    createBreakpoint: () => () => "MD",
    useClickAway: (_ref: any, cb: () => void) => {
      clickAwayCb = cb;
    },
    useKeyPressEvent: (key: string, cb: () => void) => {
      if (key === "Escape") {
        escapeCb = cb;
      }
    },
    useDebounce: (fn: () => void, _delay: number, deps: any[]) => {
      React.useEffect(() => {
        if (autoFlushDebounce) fn();
        else pendingDebounce = fn;
      }, deps);
    },
  };
});

jest.mock("@tanstack/react-query", () => ({
  useQuery: (...args: any[]) => useQueryMock(...args),
  useInfiniteQuery: () => ({
    data: undefined,
    isLoading: false,
    isFetching: false,
    isError: false,
    hasNextPage: false,
    fetchNextPage: jest.fn(),
    isFetchingNextPage: false,
  }),
  keepPreviousData: (prev: unknown) => prev,
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => useRouter(),
  usePathname: () => usePathname(),
  useSearchParams: () => useSearchParams(),
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => mockUseDeviceInfo(),
}));
jest.mock(
  "@/hooks/useLocalPreference",
  () =>
    (...args: any[]) =>
      useLocalPreference(...args)
);
jest.mock("@/components/app-wallets/AppWalletsContext", () => ({
  useAppWallets: () => useAppWalletsMock(),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => useAuthMock(),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => useSeizeConnectMock(),
}));
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => useCookieConsentMock(),
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => capacitorMock(),
}));
jest.mock("@/hooks/useSidebarSections", () => {
  const actual = jest.requireActual("@/hooks/useSidebarSections");
  return {
    __esModule: true,
    useSidebarSections: (...args: any[]) => useSidebarSectionsMock(...args),
    mapSidebarSectionsToPages: actual.mapSidebarSectionsToPages,
  };
});
jest.mock("@/hooks/useDropForgePermissions", () => ({
  useDropForgePermissions: () => useDropForgePermissionsMock(),
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamOptional: () => mockUseMyStreamOptional(),
}));
jest.mock("@/components/header/header-search/HeaderSearchModalItem", () => {
  const MockHeaderSearchModalItem = (props: HeaderSearchModalItemProps) =>
    mockHeaderSearchModalItem(props);
  MockHeaderSearchModalItem.displayName = "MockHeaderSearchModalItem";
  return {
    __esModule: true,
    default: MockHeaderSearchModalItem,
    getHeaderSearchWavePath: ({ wave }: { readonly wave: HeaderSearchWave }) =>
      `/waves/${wave.id}`,
    getNftCollectionMap: () => ({}),
    isHeaderSearchWaveDirectMessage: (wave: HeaderSearchWave) =>
      "isDirectMessage" in wave
        ? wave.isDirectMessage
        : Boolean(wave.chat?.scope?.group?.is_direct_message),
  };
});

const actualSidebarHooks = jest.requireActual(
  "@/hooks/useSidebarSections"
) as typeof import("@/hooks/useSidebarSections");
const profile = { handle: "alice", wallet: "0x1", display: "Alice", level: 1 };
const publicWaveScope = { group: null };
const createWaveResult = (overrides: Record<string, unknown> = {}): ApiWave =>
  ({
    id: "wave1",
    name: "Wave 1",
    serial_no: 1,
    chat: {
      scope: publicWaveScope,
    },
    wave: {
      admin_group: publicWaveScope,
    },
    ...overrides,
  }) as ApiWave;

const defaultSidebarSections: SidebarSection[] = [
  {
    key: "nfts",
    name: "NFTs",
    icon: () => null,
    items: [
      { name: "The Memes", href: "/the-memes" },
      { name: "NFT Activity", href: "/nft-activity" },
    ],
    subsections: [],
  },
  {
    key: "waves",
    name: "Waves",
    icon: () => null,
    items: [
      { name: "Waves", href: "/waves" },
      { name: "Discover Waves", href: "/discover" },
    ],
    subsections: [],
  },
  {
    key: "about",
    name: "About",
    icon: () => null,
    items: [{ name: "About", href: "/about" }],
    subsections: [
      {
        name: "Network & Reputation",
        items: [
          { name: "Wave Score", href: "/network/wave-score" },
          { name: "Network Nerd", href: "/network/nerd" },
        ],
      },
      {
        name: "Safe Collecting",
        items: [{ name: "Delegation Center", href: "/safe-collecting" }],
      },
    ],
  },
];

interface SetupOptions {
  queryImpl?: (params: {
    queryKey: [QueryKey, string];
    profilesRefetch: jest.Mock<Promise<unknown>, []>;
    nftsRefetch: jest.Mock<Promise<unknown>, []>;
    enabled?: boolean | undefined;
  }) =>
    | {
        isFetching: boolean;
        data: unknown;
        error?: Error | undefined;
        refetch: jest.Mock<Promise<unknown>, []>;
      }
    | undefined;
  selectedCategory?:
    | "ALL"
    | "PROFILES"
    | "NFTS"
    | "WAVES"
    | "PAGES"
    | "MESSAGES"
    | undefined;
  wavesReturn?:
    | {
        waves: unknown[];
        isFetching: boolean;
        error: Error | null;
        refetch: jest.Mock<Promise<unknown>, []>;
      }
    | undefined;
  profilesRefetch?: jest.Mock<Promise<unknown>, []> | undefined;
  nftsRefetch?: jest.Mock<Promise<unknown>, []> | undefined;
  wavesRefetch?: jest.Mock<Promise<unknown>, []> | undefined;
  sidebarSections?: SidebarSection[] | undefined;
  useActualSidebarSections?: boolean | undefined;
  dropForgePermissions?: typeof DEFAULT_DROP_FORGE_PERMISSIONS | undefined;
}

function setup(options: SetupOptions = {}) {
  const {
    queryImpl,
    selectedCategory = "ALL",
    wavesReturn,
    profilesRefetch = jest.fn(() => Promise.resolve()),
    nftsRefetch = jest.fn(() => Promise.resolve()),
    wavesRefetch = jest.fn(() => Promise.resolve()),
    sidebarSections = defaultSidebarSections,
    useActualSidebarSections = false,
    dropForgePermissions,
  } = options;
  const push = jest.fn();
  const onClose = jest.fn();
  useRouter.mockReturnValue({ push });
  usePathname.mockReturnValue("/");
  useSearchParams.mockReturnValue(new URLSearchParams());
  mockUseDeviceInfo.mockReturnValue({
    isApp: false,
    isMobileDevice: false,
    hasTouchScreen: false,
    isAppleMobile: false,
  });
  useAppWalletsMock.mockReturnValue({ appWalletsSupported: true });
  useCookieConsentMock.mockReturnValue({ country: "US" });
  capacitorMock.mockReturnValue({ isIos: false });
  if (useActualSidebarSections) {
    useSidebarSectionsMock.mockImplementation(
      (...args: Parameters<typeof actualSidebarHooks.useSidebarSections>) =>
        actualSidebarHooks.useSidebarSections(...args)
    );
  } else {
    useSidebarSectionsMock.mockReturnValue(sidebarSections);
  }
  useDropForgePermissionsMock.mockReturnValue(
    dropForgePermissions ?? { ...DEFAULT_DROP_FORGE_PERMISSIONS }
  );
  useLocalPreference.mockReturnValue([selectedCategory, jest.fn()]);
  useQueryMock.mockImplementation(({ queryKey, enabled }) => {
    if (queryKey[0] === QueryKey.WAVES_SEARCH) {
      const waveState = wavesReturn ?? {
        waves: [],
        isFetching: false,
        error: null,
        refetch: wavesRefetch,
      };
      return {
        isFetching: enabled === false ? false : waveState.isFetching,
        data: enabled === false ? undefined : waveState.waves,
        error: enabled === false ? undefined : waveState.error,
        refetch: waveState.refetch,
      };
    }
    if (queryImpl) {
      return queryImpl({
        queryKey: queryKey as [QueryKey, string],
        profilesRefetch,
        nftsRefetch,
        enabled,
      });
    }
    if (enabled === false) {
      const refetch =
        queryKey[0] === QueryKey.PROFILE_SEARCH ? profilesRefetch : nftsRefetch;
      return {
        isFetching: false,
        data: undefined,
        error: undefined,
        refetch,
      };
    }

    if (queryKey[0] === QueryKey.PROFILE_SEARCH) {
      return {
        isFetching: false,
        data: [profile],
        error: undefined,
        refetch: profilesRefetch,
      };
    }
    return {
      isFetching: false,
      data: [],
      error: undefined,
      refetch: nftsRefetch,
    };
  });
  const renderResult = render(
    <HeaderSearchModal onClose={onClose} wave={null} />
  );
  return {
    onClose,
    push,
    profilesRefetch,
    nftsRefetch,
    wavesRefetch,
    ...renderResult,
  };
}

const getSearchInput = () =>
  screen.getByRole("combobox", { name: "Search 6529" });

describe("HeaderSearchModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    mockUseWaveDropsSearch.mockReturnValue({
      drops: [],
      isLoading: false,
      isFetching: false,
      isError: false,
      hasNextPage: false,
    });
    autoFlushDebounce = true;
    pendingDebounce = null;
    mockUseMyStreamOptional.mockReturnValue(null);
    useAuthMock.mockReturnValue({ connectedProfile: null });
    useSeizeConnectMock.mockReturnValue({ address: undefined });
  });

  it("associates the search input with an accessible label", () => {
    setup();
    expect(getSearchInput()).toHaveAttribute("aria-expanded", "false");
    expect(getSearchInput()).not.toHaveAttribute("aria-controls");
  });

  it("restores session queries within the active profile scope", () => {
    sessionStorage.setItem("headerSearchLastQuery:profile-a", "alpha");
    sessionStorage.setItem("headerSearchLastQuery:profile-b", "beta");
    useAuthMock.mockReturnValue({
      connectedProfile: { id: "profile-a", primary_wallet: "0xA" },
    });
    const { onClose, rerender } = setup();

    expect(getSearchInput()).toHaveValue("alpha");

    useAuthMock.mockReturnValue({
      connectedProfile: { id: "profile-b", primary_wallet: "0xB" },
    });
    rerender(<HeaderSearchModal onClose={onClose} wave={null} />);

    expect(getSearchInput()).toHaveValue("beta");
    expect(sessionStorage.getItem("headerSearchLastQuery:profile-a")).toBe(
      "alpha"
    );
    expect(sessionStorage.getItem("headerSearchLastQuery:profile-b")).toBe(
      "beta"
    );
  });

  it("falls back to anonymous storage for an incomplete profile payload", () => {
    sessionStorage.setItem("headerSearchLastQuery:anonymous", "public query");
    useAuthMock.mockReturnValue({
      connectedProfile: { id: null, primary_wallet: null },
    });

    setup();

    expect(getSearchInput()).toHaveValue("public query");
  });

  it("calls onClose when escape is pressed", () => {
    const { onClose } = setup();
    escapeCb();
    expect(onClose).toHaveBeenCalled();
  });

  it("renders search results when query returns items", () => {
    setup();
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "abc" } });
    expect(mockUseWaveDropsSearch.mock.calls.at(-1)?.[0]).toMatchObject({
      term: "abc",
      enabled: false,
    });
    const profiles = screen.getByRole("group", { name: "Profiles" });
    expect(within(profiles).getByText("Profiles")).toBeVisible();
    expect(screen.getAllByTestId("item").length).toBeGreaterThan(0);
    expect(input).toHaveAttribute(
      "aria-controls",
      "header-search-results-listbox"
    );
    expect(
      screen.getByRole("tabpanel", { name: "All results" })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).not.toHaveAttribute("aria-label");
    expect(
      screen.queryByText(
        "Use arrow keys to move through results and Enter to open."
      )
    ).not.toBeInTheDocument();
  });

  it("searches waves with the settled modal query", () => {
    setup();
    fireEvent.change(getSearchInput(), { target: { value: "signers" } });

    expect(useQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: [
          QueryKey.WAVES_SEARCH,
          expect.objectContaining({
            name: "signers",
            surface: "header",
            page_size: 20,
          }),
        ],
        enabled: true,
      })
    );
  });

  it("keeps the modal header stable when results load", () => {
    const scrollIntoViewMock = HTMLElement.prototype
      .scrollIntoView as jest.Mock;
    scrollIntoViewMock.mockClear();
    setup();
    const input = getSearchInput();

    fireEvent.change(input, { target: { value: "abc" } });

    expect(screen.getAllByTestId("item").length).toBeGreaterThan(0);
    expect(scrollIntoViewMock).not.toHaveBeenCalled();
  });

  it("opens the selected wave result instead of toggling it off", () => {
    const activeWaveSet = jest.fn();
    const wave = createWaveResult();
    mockUseMyStreamOptional.mockReturnValue({
      activeWave: {
        id: wave.id,
        set: activeWaveSet,
      },
    });

    setup({
      selectedCategory: "WAVES",
      wavesReturn: {
        waves: [wave],
        isFetching: false,
        error: null,
        refetch: jest.fn(() => Promise.resolve()),
      },
      queryImpl: ({ queryKey, profilesRefetch, nftsRefetch }) => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch:
          queryKey[0] === QueryKey.PROFILE_SEARCH
            ? profilesRefetch
            : nftsRefetch,
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "wave" } });
    const waveItemCall = mockHeaderSearchModalItem.mock.calls.find(
      ([props]) => props.content === wave
    );

    expect(waveItemCall).toBeDefined();
    waveItemCall?.[0].onWaveSelect(wave);
    expect(activeWaveSet).toHaveBeenCalledWith(wave.id, {
      isDirectMessage: false,
    });
  });

  it("uses the non-direct-message search service for site search", async () => {
    setup();

    fireEvent.change(getSearchInput(), { target: { value: "wave" } });

    const query = useQueryMock.mock.calls.find(
      ([options]) =>
        options.queryKey[0] === QueryKey.WAVES_SEARCH &&
        options.queryKey[1].name === "wave"
    )?.[0];
    expect(query).toBeDefined();
    (commonApiFetch as jest.Mock).mockResolvedValueOnce({
      data: [],
      page: 1,
      next: false,
    });
    await query.queryFn();
    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: "v2/waves",
      params: expect.objectContaining({
        name: "wave",
        direct_message: "false",
        page_size: "20",
        view: "SEARCH",
      }),
      headers: undefined,
      errorMode: "structured",
    });
  });

  it("clears search input when the clear button is pressed", () => {
    setup();
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "faq" } });

    const clearButton = screen.getByRole("button", { name: "Clear search" });
    fireEvent.click(clearButton);

    expect(input).toHaveValue("");
  });

  it("includes navigation pages in search results when query matches", () => {
    setup();
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "Delegation" } });

    const pages = screen.getByRole("group", { name: "Pages" });
    expect(within(pages).getByText("Pages")).toBeVisible();
    const renderedItems = screen
      .getAllByTestId("item")
      .map((element) => element.textContent ?? "");
    expect(
      renderedItems.some((content) => content.includes('"type":"PAGE"'))
    ).toBe(true);
  });

  it("finds the Tech about page from sidebar pages", () => {
    setup({
      sidebarSections: [
        ...defaultSidebarSections,
        {
          key: "about",
          name: "About",
          icon: () => null,
          items: [],
          subsections: [
            {
              name: "Resources",
              items: [{ name: "Tech", href: "/about/tech" }],
            },
          ],
        },
      ],
    });
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "tech" } });

    const renderedItems = screen
      .getAllByTestId("item")
      .map((element) => element.textContent ?? "");
    expect(
      renderedItems.some(
        (content) =>
          content.includes('"title":"Tech"') &&
          content.includes('"/about/tech"') &&
          content.includes('"breadcrumbs":["About","Resources"]')
      )
    ).toBe(true);
  });

  it.each([
    "6529 Apps",
    "6529 Desktop Classic",
    "6529 Mobile",
    "apps",
    "mobile",
  ])("finds the 6529 Apps page for %s", async (query) => {
    setup({
      selectedCategory: "PAGES",
      useActualSidebarSections: true,
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    fireEvent.change(getSearchInput(), {
      target: { value: query },
    });

    expect(
      await screen.findByRole("link", { name: "6529 Apps" })
    ).toHaveAttribute("href", "/about/6529-apps");
  });

  it.each(["6529 Desktop", "desktop", "/desktop", "desktop download"])(
    "finds the new Desktop download page for %s",
    async (query) => {
      setup({ selectedCategory: "PAGES", useActualSidebarSections: true });

      fireEvent.change(getSearchInput(), { target: { value: query } });

      expect(
        await screen.findByRole("link", { name: "6529 Desktop" })
      ).toHaveAttribute("href", "/desktop");
    }
  );

  const networkPage = {
    title: "Estado de la red",
    href: "/network/health",
    breadcrumbs: ["Acerca de", "Red y reputación"],
  };
  it.each([
    { query: "Estado de la red", ...networkPage },
    { query: "Network Health", ...networkPage },
    { query: "Network & Reputation Network Health", ...networkPage },
    {
      query: "Notifications",
      title: "Notificaciones",
      href: "/notifications",
      breadcrumbs: ["Cuenta"],
    },
    {
      query: "Join 6529",
      title: "Unirse a 6529",
      href: "/join-6529",
      breadcrumbs: ["Principal"],
    },
  ])(
    "finds a unique localized page for $query",
    async ({ query, title, href, breadcrumbs }) => {
      await loadLocaleMessages("es-ES");
      const languages = jest
        .spyOn(navigator, "languages", "get")
        .mockReturnValue(["es-ES"]);
      try {
        setup({ selectedCategory: "PAGES", useActualSidebarSections: true });
        fireEvent.change(screen.getByRole("combobox"), {
          target: { value: query },
        });
        const link = await screen.findByRole("link", { name: title });
        expect(link).toHaveAttribute("href", href);
        expect(link.closest('[data-testid="item"]')?.textContent).toContain(
          `"breadcrumbs":${JSON.stringify(breadcrumbs)}`
        );
        expect(screen.queryByRole("link", { name: "Validador" })).toBeNull();
      } finally {
        languages.mockRestore();
      }
    }
  );

  it("tags missing Spanish page and group entries with the US fallback", async () => {
    const getDictionary = dictionaries.getLocaleDictionary;
    const partial = { ...getDictionary("es-ES") };
    delete partial["about.contents.pages.networkHealth"];
    delete partial["about.contents.groups.networkReputation"];
    const lookup = jest
      .spyOn(dictionaries, "getLocaleDictionary")
      .mockImplementation((locale) =>
        locale === "es-ES" ? partial : getDictionary(locale)
      );
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["es-ES"]);
    try {
      setup({ selectedCategory: "PAGES", useActualSidebarSections: true });
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: "Network Health" },
      });
      const link = await screen.findByRole("link", { name: "Network Health" });
      expect(link).toHaveAttribute("href", "/network/health");
      const result = link.closest('[data-testid="item"]')?.textContent;
      expect(result).toContain('"titleLocale":"en-US"');
      expect(result).toContain('"breadcrumbLocale":"es-ES"');
      expect(result).toContain('"subsectionLocale":"en-US"');
      expect(result).toContain(
        '"breadcrumbs":["Acerca de","Network & Reputation"]'
      );
    } finally {
      languages.mockRestore();
      lookup.mockRestore();
    }
  });

  it("keeps Validator out of newcomer search navigation", () => {
    autoFlushDebounce = false;
    setup({ selectedCategory: "PAGES" });
    fireEvent.change(getSearchInput(), { target: { value: "validator" } });
    expect(screen.getByText('Searching for "validator"')).toBeInTheDocument();
    act(() => pendingDebounce?.());
    expect(
      screen.getByText('No matches in Pages for "validator"')
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Validator" })).toBeNull();
    expect(screen.queryByRole("link", { name: "6529 Validator" })).toBeNull();
  });

  it.each(["validator", "6529 Validator", "/validator"])(
    "finds the member Validator page for %s",
    async (query) => {
      useAuthMock.mockReturnValue({
        connectedProfile: profile,
        isAuthenticated: true,
      });
      setup({
        selectedCategory: "PAGES",
        queryImpl: () => ({
          isFetching: false,
          data: [],
          error: undefined,
          refetch: jest.fn(() => Promise.resolve()),
        }),
      });

      fireEvent.change(getSearchInput(), { target: { value: query } });

      expect(
        await screen.findByRole("link", { name: "Validator" })
      ).toHaveAttribute("href", "/validator");
    }
  );

  it("finds the Network Wave Score page by formula aliases", () => {
    setup();
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "wave rep formula" } });

    const renderedItems = screen
      .getAllByTestId("item")
      .map((element) => element.textContent ?? "");
    expect(
      renderedItems.some(
        (content) =>
          content.includes('"title":"Wave Score"') &&
          content.includes('"/network/wave-score"') &&
          content.includes('"breadcrumbs":["About","Network & Reputation"]')
      )
    ).toBe(true);
  });

  it("shows one Network Nerd page result for cards and interactions aliases", async () => {
    setup({
      selectedCategory: "PAGES",
      useActualSidebarSections: true,
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "interactions leaderboard" } });

    const renderedItems = (await screen.findAllByTestId("item")).map(
      (element) => element.textContent ?? ""
    );
    const networkNerdItems = renderedItems.filter((content) =>
      content.includes('"/network/nerd"')
    );

    expect(networkNerdItems).toHaveLength(1);
    expect(networkNerdItems[0]).toContain('"title":"Network Nerd"');
    expect(networkNerdItems[0]).toContain(
      '"breadcrumbs":["About","Network & Reputation"]'
    );
    expect(networkNerdItems[0]).not.toContain(
      '"title":"Network Nerd Cards Collected"'
    );
    expect(networkNerdItems[0]).not.toContain(
      '"title":"Network Nerd Interactions"'
    );
  });

  it("matches close pluralized page titles for page searches", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "nfts",
          name: "NFTs",
          icon: () => null,
          items: [{ name: "Memes Calendar", href: "/meme-calendar" }],
          subsections: [],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "meme calendar" } });

    const items = await screen.findAllByTestId("item");
    expect(
      items.some(
        (item) =>
          (item.textContent ?? "").includes('"title":"Memes Calendar"') &&
          (item.textContent ?? "").includes('"/meme-calendar"')
      )
    ).toBe(true);
  });

  it("matches close singularized page titles for page searches", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "nfts",
          name: "NFTs",
          icon: () => null,
          items: [{ name: "Meme Calendar", href: "/meme-calendar" }],
          subsections: [],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "memes calendar" } });

    const items = await screen.findAllByTestId("item");
    expect(
      items.some(
        (item) =>
          (item.textContent ?? "").includes('"title":"Meme Calendar"') &&
          (item.textContent ?? "").includes('"/meme-calendar"')
      )
    ).toBe(true);
  });

  it("matches partial token page searches with close pluralization", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "nfts",
          name: "NFTs",
          icon: () => null,
          items: [{ name: "Memes Calendar", href: "/meme-calendar" }],
          subsections: [],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "meme cal" } });

    const items = await screen.findAllByTestId("item");
    expect(
      items.some(
        (item) =>
          (item.textContent ?? "").includes('"title":"Memes Calendar"') &&
          (item.textContent ?? "").includes('"/meme-calendar"')
      )
    ).toBe(true);
  });

  it("matches page queries that span breadcrumbs and titles", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "about",
          name: "About",
          icon: () => null,
          items: [],
          subsections: [
            {
              name: "Network & Reputation",
              items: [{ name: "Network Health", href: "/network/health" }],
            },
          ],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "network reputation health" } });

    const items = await screen.findAllByTestId("item");
    expect(
      items.some(
        (item) =>
          (item.textContent ?? "").includes('"title":"Network Health"') &&
          (item.textContent ?? "").includes('"/network/health"')
      )
    ).toBe(true);
  });

  it("prioritizes exact href matches ahead of title and breadcrumb fallbacks", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "about",
          name: "About",
          icon: () => null,
          items: [{ name: "Network Health", href: "/about/network-health" }],
          subsections: [
            {
              name: "Network & Reputation",
              items: [{ name: "Network Health", href: "/network/health" }],
            },
          ],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "/network/health" } });

    const items = await screen.findAllByTestId("item");
    expect(items[0]?.textContent).toContain('"/network/health"');
  });

  it("prioritizes path-like partial href queries ahead of token-based title matches", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "about",
          name: "About",
          icon: () => null,
          items: [{ name: "Network Health", href: "/about/network-health" }],
          subsections: [
            {
              name: "Network & Reputation",
              items: [{ name: "Network Health", href: "/network/health" }],
            },
          ],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "/network/he" } });

    const items = await screen.findAllByTestId("item");
    expect(items[0]?.textContent).toContain('"/network/health"');
  });

  it("includes drop forge pages in search results when accessible", () => {
    setup({
      selectedCategory: "PAGES",
      dropForgePermissions: {
        hasWallet: true,
        permissionsLoading: false,
        canAccessLanding: true,
        canAccessCraft: true,
        canAccessLaunch: true,
        canAccessLaunchPage: true,
        isDistributionAdmin: true,
        isClaimsAdmin: true,
        isDropForgeAdmin: false,
      },
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "drop forge" } });

    const renderedItems = screen
      .getAllByTestId("item")
      .map((element) => element.textContent ?? "");
    expect(
      renderedItems.some((content) => content.includes('"/drop-forge"'))
    ).toBe(true);
    expect(
      renderedItems.some((content) => content.includes('"/drop-forge/craft"'))
    ).toBe(true);
    expect(
      renderedItems.some((content) => content.includes('"/drop-forge/launch"'))
    ).toBe(true);
  });

  it("prioritizes exact page title matches ahead of partial matches", async () => {
    setup({
      selectedCategory: "PAGES",
      sidebarSections: [
        {
          key: "about",
          name: "About",
          icon: () => null,
          items: [],
          subsections: [
            {
              name: "Delegation",
              items: [
                {
                  name: "Wallet FAQ",
                  href: "/safe-collecting/faq",
                },
              ],
            },
            {
              name: "Support",
              items: [{ name: "FAQ", href: "/about/faq" }],
            },
          ],
        },
      ],
      queryImpl: () => ({
        isFetching: false,
        data: [],
        error: undefined,
        refetch: jest.fn(() => Promise.resolve()),
      }),
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "faq" } });

    const items = await screen.findAllByTestId("item");
    expect(items[0]?.textContent).toContain('"title":"FAQ"');
    expect(items[1]?.textContent).toContain('"title":"Wallet FAQ"');
  });

  it.each(["delegation", "delegations"])(
    "finds all Safe Collecting pages through the legacy search alias %s",
    async (query) => {
      const pages = [
        { name: "Safe Collecting", href: "/safe-collecting" },
        { name: "TAP Guide", href: "/safe-collecting/tap-guide" },
        { name: "FAQ", href: "/safe-collecting/faq" },
        {
          name: "Consolidation Use Cases",
          href: "/safe-collecting/consolidation-use-cases",
        },
        { name: "Wallet Checker", href: "/safe-collecting/wallet-checker" },
      ];
      setup({
        selectedCategory: "PAGES",
        sidebarSections: [
          {
            key: "about",
            name: "About",
            icon: () => null,
            items: [],
            subsections: [{ name: "Safe Collecting", items: pages }],
          },
        ],
        queryImpl: () => ({
          isFetching: false,
          data: [],
          error: undefined,
          refetch: jest.fn(() => Promise.resolve()),
        }),
      });
      fireEvent.change(getSearchInput(), { target: { value: query } });
      const items = await screen.findAllByTestId("item");
      expect(items).toHaveLength(5);
      for (const page of pages) {
        expect(
          items.some(
            (item) =>
              item.textContent?.includes(`"href":"${page.href}"`) &&
              item.textContent?.includes(`"title":"${page.name}"`)
          )
        ).toBe(true);
      }
    }
  );

  it("renders result categories in deterministic order in All view", async () => {
    const profiles = [
      { handle: "alice", wallet: "0x1" },
      { handle: "bob", wallet: "0x2" },
      { handle: "carol", wallet: "0x3" },
    ];
    const nfts = [
      { id: 1, name: "NFT One", contract: "0xabc" },
      { id: 2, name: "NFT Two", contract: "0xabc" },
    ];
    const waves = [
      { id: "w1", serial_no: 1 },
      { id: "w2", serial_no: 2 },
      { id: "w3", serial_no: 3 },
      { id: "w4", serial_no: 4 },
    ];

    setup({
      sidebarSections: [
        {
          key: "about",
          name: "About",
          icon: () => null,
          items: [],
          subsections: [
            {
              name: "Support",
              items: [{ name: "FAQ", href: "/about/faq" }],
            },
          ],
        },
      ],
      queryImpl: ({ queryKey }) => {
        const [key] = queryKey;
        if (key === QueryKey.PROFILE_SEARCH) {
          return {
            isFetching: false,
            data: profiles,
            error: undefined,
            refetch: jest.fn(() => Promise.resolve()),
          };
        }
        return {
          isFetching: false,
          data: nfts,
          error: undefined,
          refetch: jest.fn(() => Promise.resolve()),
        };
      },
      wavesReturn: {
        waves,
        isFetching: false,
        error: null,
        refetch: jest.fn(() => Promise.resolve()),
      },
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "faq" } });

    const listbox = await screen.findByRole("listbox", { name: "all results" });
    expect(listbox).not.toHaveAttribute("aria-owns");
    const results = within(listbox);
    const groups = results.getAllByRole("group");
    const labels = ["Pages", "NFTs", "Profiles", "Waves"];
    expect(groups).toHaveLength(labels.length);
    groups.forEach((group, index) => {
      const label = labels[index]!;
      expect(group).toHaveAttribute("role", "group");
      expect(group).toHaveAccessibleName(label);
      expect(within(group).getByText(label)).toBeVisible();
      expect(within(group).getAllByTestId("item").length).toBeGreaterThan(0);
    });
    expect(results.queryByRole("heading")).not.toBeInTheDocument();
    expect(results.queryByRole("button")).not.toBeInTheDocument();
    expect(results.getAllByTestId("item")).toEqual(
      screen.getAllByTestId("item")
    );

    const actions = screen.getByRole("group", { name: "View all results" });
    expect(listbox.previousElementSibling).toBe(actions);
    const expand = within(actions).getByRole("button", {
      name: "View all Waves",
    });
    expand.focus();
    fireEvent.click(expand);
    expect(input).toHaveFocus();
  });

  it("requests server-ranked profile results", async () => {
    setup({ selectedCategory: "PROFILES" });

    fireEvent.change(getSearchInput(), { target: { value: "gelato" } });

    const profileQueryOptions = [...useQueryMock.mock.calls]
      .reverse()
      .find(
        ([options]) =>
          options.queryKey[0] === QueryKey.PROFILE_SEARCH &&
          options.queryKey[1] === "gelato"
      )?.[0];
    expect(profileQueryOptions).toBeDefined();

    (commonApiFetch as jest.Mock).mockResolvedValueOnce([]);
    await profileQueryOptions?.queryFn();

    // The identity search ranks by level on the server, wallets without a
    // profile included.
    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: "identities",
      params: { search: "gelato", limit: "10" },
      signal: undefined,
    });
  });

  it("triggers onClose on click away", () => {
    const { onClose } = setup();
    clickAwayCb();
    expect(onClose).toHaveBeenCalled();
  });

  it.each([true, false])(
    "tracks a profile when NFTs arrive above it (profile retained: %s)",
    (retained) => {
      const second = { ...profile, handle: "alicetwo", wallet: "0x2" };
      let profiles = [profile, second];
      let loaded = false;
      const { push, onClose, rerender } = setup({
        queryImpl: ({ queryKey, profilesRefetch, nftsRefetch }) =>
          queryKey[0] === QueryKey.PROFILE_SEARCH
            ? { data: profiles, isFetching: false, refetch: profilesRefetch }
            : {
                data: loaded ? [{ contract: "0xabc", id: 1, name: "NFT" }] : [],
                isFetching: !loaded,
                refetch: nftsRefetch,
              },
      });
      const input = getSearchInput();
      fireEvent.change(input, { target: { value: "alice" } });
      fireEvent.keyDown(input, { key: "ArrowDown" });
      const active = input.getAttribute("aria-activedescendant") ?? "";
      expect(document.getElementById(active)).toHaveTextContent("alicetwo");

      loaded = true;
      if (!retained) profiles = [profile];
      rerender(<HeaderSearchModal onClose={onClose} wave={null} />);
      expect(screen.getAllByTestId("item")[0]).toHaveTextContent("0xabc");
      if (retained) {
        expect(input).toHaveAttribute("aria-activedescendant", active);
        expect(document.getElementById(active)).toHaveTextContent("alicetwo");
        expect(document.getElementById(active)).toHaveTextContent(
          '"isSelected":true'
        );
        fireEvent.keyDown(input, { key: "Enter" });
        expect(push).toHaveBeenCalledWith("/alicetwo/");
      } else {
        expect(input).not.toHaveAttribute("aria-activedescendant");
        fireEvent.keyDown(input, { key: "Enter" });
        expect(push).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
      }
    }
  );

  it("keeps the same page active when localized titles reverse order", async () => {
    await loadLocaleMessages("de-DE");
    const pages = (first: string, second: string): SidebarSection[] => [
      {
        key: "nfts",
        name: "NFTs",
        icon: () => null,
        items: [
          { name: first, href: "/needle-a" },
          { name: second, href: "/needle-b" },
        ],
        subsections: [],
      },
    ];
    const { push } = setup({
      selectedCategory: "PAGES",
      sidebarSections: pages("Needle Apple", "Needle Bicycle"),
    });
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "needle" } });
    fireEvent.keyDown(input, { key: "End" });
    const active = input.getAttribute("aria-activedescendant") ?? "";
    expect(document.getElementById(active)).toHaveTextContent("Needle Bicycle");
    useSidebarSectionsMock.mockReturnValue(
      pages("Needle Zug", "Needle Fahrrad")
    );
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(screen.getAllByTestId("item")[0]).toHaveTextContent(
        "Needle Fahrrad"
      );
      expect(input).toHaveAttribute("aria-activedescendant", active);
      expect(document.getElementById(active)).toHaveTextContent(
        "Needle Fahrrad"
      );
      fireEvent.keyDown(input, { key: "Enter" });
      expect(push).toHaveBeenCalledWith("/needle-b");
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("navigates on enter key", () => {
    const { push } = setup();
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "alice" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(push).toHaveBeenCalled();
  });

  it("does not open a result when Enter is pressed on the clear button", () => {
    const { push } = setup();
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "alice" } });

    const clearButton = screen.getByRole("button", { name: "Clear search" });
    clearButton.focus();
    fireEvent.keyDown(clearButton, { key: "Enter" });

    expect(push).not.toHaveBeenCalled();
  });

  it("keeps every result type visible before and after searching", () => {
    setup();
    for (const label of [
      "All",
      "Pages",
      "NFTs",
      "Profiles",
      "Waves",
      "Messages",
    ]) {
      expect(
        screen.getAllByRole("tab", { name: new RegExp(`^${label} 0$`) })
      ).toHaveLength(2);
    }
  });

  it("searches all readable Waves only in Messages and opens the matched message", async () => {
    mockUseWaveDropsSearch.mockReturnValue({
      drops: [
        {
          stableKey: "global-drop",
          serial_no: 42,
          wave: { id: "target-wave", name: "Target Wave", is_dm_wave: true },
          author: { handle: "alice", primary_address: "0x1", pfp: null },
          parts: [{ content: "hello from all Waves" }],
          created_at: 1713744000000,
        },
      ],
      isLoading: false,
      isFetching: false,
      isError: false,
      hasNextPage: false,
    });
    const { push, onClose, unmount } = setup({ selectedCategory: "MESSAGES" });
    const input = screen.getByRole("combobox", { name: "Search messages" });
    expect(
      screen.queryByRole("button", { name: /^Remove wave filter/ })
    ).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "hello" } });
    expect(mockUseWaveDropsSearch.mock.calls.at(-1)?.[0]).toMatchObject({
      wave: null,
      term: "hello",
      allowGlobalSearch: true,
      enabled: true,
    });
    expect(
      useQueryMock.mock.calls
        .filter(([options]) =>
          [QueryKey.PROFILE_SEARCH, QueryKey.NFTS_SEARCH].includes(
            options.queryKey[0]
          )
        )
        .every(([options]) => !options.enabled)
    ).toBe(true);
    await screen.findByRole("button", {
      name: "Open message 42 by alice in Target Wave",
    });
    const resultStatus = document.getElementById(
      "wave-drops-search-results-status"
    );
    expect(resultStatus).toHaveAttribute("role", "status");
    expect(resultStatus).toHaveAttribute("aria-live", "polite");
    expect(resultStatus).toHaveTextContent("hello");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input).toHaveValue("");
    screen
      .getAllByRole("tab", { name: /^Messages/ })
      .forEach((tab) => expect(tab).toHaveAttribute("aria-selected", "true"));
    fireEvent.change(input, { target: { value: "hello" } });
    const result = await screen.findByRole("button", {
      name: "Open message 42 by alice in Target Wave",
    });
    expect(screen.getAllByRole("tab", { name: /^All 0$/ })).toHaveLength(2);
    expect(screen.getAllByRole("tab", { name: /^Messages 1$/ })).toHaveLength(
      2
    );
    fireEvent.click(result);
    expect(push).toHaveBeenCalledWith("/messages/target-wave?serialNo=42");
    expect(onClose).toHaveBeenCalled();
    unmount();
    const setActiveWave = jest.fn();
    mockUseMyStreamOptional.mockReturnValue({
      activeWave: { set: setActiveWave },
    });
    const inWave = setup({ selectedCategory: "MESSAGES" });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Search messages" }),
      { target: { value: "hello" } }
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Open message 42 by alice in Target Wave",
      })
    );
    expect(setActiveWave).toHaveBeenCalledWith("target-wave", {
      isDirectMessage: true,
      serialNo: 42,
    });
    expect(inWave.push).not.toHaveBeenCalled();
    expect(inWave.onClose).toHaveBeenCalled();
  });

  it("hides results from the previous query while the new query is settling", () => {
    autoFlushDebounce = false;
    setup({
      queryImpl: ({ queryKey, profilesRefetch, nftsRefetch }) => ({
        isFetching: false,
        data:
          queryKey[0] === QueryKey.PROFILE_SEARCH && queryKey[1] === "meme"
            ? [profile]
            : [],
        error: undefined,
        refetch:
          queryKey[0] === QueryKey.PROFILE_SEARCH
            ? profilesRefetch
            : nftsRefetch,
      }),
    });
    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "meme" } });
    act(() => pendingDebounce?.());
    expect(screen.getAllByTestId("item").length).toBeGreaterThan(0);

    fireEvent.change(input, { target: { value: "wallet" } });

    expect(screen.queryByTestId("item")).not.toBeInTheDocument();
    expect(screen.getByText('Searching for "wallet"')).toBeInTheDocument();
  });

  it("shows partial category failures without hiding successful results", () => {
    const wavesRefetch = jest.fn(() => Promise.resolve());
    const profilesRefetch = jest.fn(() => Promise.resolve());
    const nftsRefetch = jest.fn(() => Promise.resolve());
    setup({
      profilesRefetch,
      nftsRefetch,
      wavesReturn: {
        waves: [],
        isFetching: false,
        error: new Error("Wave search failed"),
        refetch: wavesRefetch,
      },
    });
    fireEvent.change(getSearchInput(), { target: { value: "alice" } });

    expect(screen.getByTestId("item")).toBeInTheDocument();
    expect(
      screen.getByText("Waves results could not be loaded.")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(wavesRefetch).toHaveBeenCalledTimes(1);
    expect(profilesRefetch).not.toHaveBeenCalled();
    expect(nftsRefetch).not.toHaveBeenCalled();
  });

  it("shows an error message and allows retry when a search fails", async () => {
    const profilesRefetch = jest.fn(() => Promise.resolve());
    const { wavesRefetch: wavesRefetchMock } = setup({
      profilesRefetch,
      queryImpl: ({ queryKey, profilesRefetch, nftsRefetch }) => {
        const [key, search] = queryKey;
        if (key === QueryKey.PROFILE_SEARCH) {
          const shouldError = typeof search === "string" && search.length >= 3;
          return {
            isFetching: false,
            data: [],
            error: shouldError ? new Error("Failed to fetch") : undefined,
            refetch: profilesRefetch,
          };
        }
        return {
          isFetching: false,
          data: [],
          error: undefined,
          refetch: nftsRefetch,
        };
      },
    });

    const input = getSearchInput();
    fireEvent.change(input, { target: { value: "alice" } });

    expect(
      await screen.findByText(
        "Something went wrong while searching. Please try again."
      )
    ).toBeInTheDocument();

    const retryButton = await screen.findByRole("button", {
      name: /try again/i,
    });
    fireEvent.click(retryButton);

    expect(profilesRefetch).toHaveBeenCalled();
    expect(wavesRefetchMock).not.toHaveBeenCalled();
  });
});
