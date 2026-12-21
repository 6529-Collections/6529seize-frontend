import HeaderSearchButton from "@/components/header/header-search/HeaderSearchButton";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useClickAway, useKey, useKeyPressEvent } from "react-use";
import type { Handler, KeyFilter } from "react-use/lib/useKey";
import { DEFAULT_DROP_FORGE_PERMISSIONS } from "../../../helpers/dropForgePermissions";

jest.mock("focus-trap-react", () => jest.requireActual("focus-trap-react"));
jest.mock("react-use");
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    connectionState: "disconnected",
    address: undefined,
  }),
}));

const useQueryMock = jest.fn();
const useRouterMock = jest.fn();
const usePathnameMock = jest.fn();
const useSearchParamsMock = jest.fn();
const useHeaderSearchWavesMock = jest.fn();
const useLocalPreferenceMock = jest.fn();
const useKeyMock = useKey as jest.MockedFunction<typeof useKey>;
const useClickAwayMock = useClickAway as jest.MockedFunction<
  typeof useClickAway
>;
const useKeyPressEventMock = useKeyPressEvent as jest.MockedFunction<
  (key: KeyFilter, keydown?: Handler | null, keyup?: Handler | null) => void
>;

const useAppWalletsMock = jest.fn();
const useCookieConsentMock = jest.fn();
const useSidebarSectionsMock = jest.fn();
const capacitorMock = jest.fn();
const useDropForgePermissionsMock = jest.fn();

let escapeHandler: (() => void) | null = null;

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

jest.mock("next/navigation", () => ({
  useRouter: () => useRouterMock(),
  usePathname: () => usePathnameMock(),
  useSearchParams: () => useSearchParamsMock(),
}));

jest.mock(
  "@/components/header/header-search/header-search-modal/useHeaderSearchWaves",
  () => ({
    useHeaderSearchWaves: (name: string, enabled: boolean) =>
      useHeaderSearchWavesMock(name, enabled),
  })
);

jest.mock("@/hooks/useLocalPreference", () => ({
  __esModule: true,
  default: (...args: any[]) => useLocalPreferenceMock(...args),
}));

jest.mock("@/components/utils/animation/CommonAnimationWrapper", () => ({
  __esModule: true,
  default: ({ children }: any) => <div>{children}</div>,
}));

jest.mock("@/components/utils/animation/CommonAnimationOpacity", () => ({
  __esModule: true,
  default: ({ children, elementRole }: any) => (
    <div role={elementRole}>{children}</div>
  ),
}));

jest.mock("@/hooks/useDeviceInfo");
jest.mock("@/components/app-wallets/AppWalletsContext", () => ({
  useAppWallets: () => useAppWalletsMock(),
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

const useDeviceInfoMock = useDeviceInfo as jest.MockedFunction<
  typeof useDeviceInfo
>;

const defaultSidebarSections = [
  {
    key: "about",
    name: "About",
    icon: () => null,
    items: [],
    subsections: [
      {
        name: "Safe Collecting",
        items: [{ name: "Delegation Center", href: "/safe-collecting" }],
      },
    ],
  },
];

beforeAll(async () => {
  // The modal loads through next/dynamic. Warm the module registry so the
  // first open is bounded by the lazy mount, not by cold ts-jest transforms.
  await import("@/components/header/header-search/HeaderSearchModal");
});

beforeEach(() => {
  jest.clearAllMocks();
  escapeHandler = null;
  useKeyMock.mockImplementation(() => {});
  useClickAwayMock.mockImplementation(() => {});
  useKeyPressEventMock.mockImplementation(
    (key: KeyFilter, keydown?: Handler | null, _keyup?: Handler | null) => {
      const isEscape =
        key === "Escape" || (Array.isArray(key) && key.includes("Escape"));
      if (isEscape && keydown) {
        escapeHandler = () => keydown(new KeyboardEvent("keydown"));
      }
    }
  );
  useQueryMock.mockImplementation(({ queryKey }) => {
    switch (queryKey[0]) {
      case QueryKey.PROFILE_SEARCH:
      case QueryKey.NFTS_SEARCH:
        return {
          isFetching: false,
          data: [],
          error: undefined,
          refetch: jest.fn(),
        };
      default:
        return {
          isFetching: false,
          data: [],
          error: undefined,
          refetch: jest.fn(),
        };
    }
  });
  useRouterMock.mockReturnValue({ push: jest.fn() });
  usePathnameMock.mockReturnValue("/");
  useSearchParamsMock.mockReturnValue(new URLSearchParams());
  useHeaderSearchWavesMock.mockReturnValue({
    waves: [],
    isFetching: false,
    error: null,
    refetch: jest.fn(),
  });
  useLocalPreferenceMock.mockReturnValue(["ALL", jest.fn()]);
  useDeviceInfoMock.mockReturnValue({ isApp: false } as any);
  useAppWalletsMock.mockReturnValue({ appWalletsSupported: true });
  useCookieConsentMock.mockReturnValue({ country: "US" });
  capacitorMock.mockReturnValue({ isIos: false });
  useSidebarSectionsMock.mockReturnValue(defaultSidebarSections);
  useDropForgePermissionsMock.mockReturnValue({
    ...DEFAULT_DROP_FORGE_PERMISSIONS,
  });
});

const SITE_SEARCH_DIALOG_TITLE = "Search 6529";
const SITE_SEARCH_PLACEHOLDER = "Search 6529.io";

describe("HeaderSearchModal focus management", () => {
  it.each([
    {
      languages: ["fr-FR"],
      title: "Rechercher sur 6529",
      placeholder: "Rechercher des messages",
      idle: "Prêt à rechercher",
      lang: "fr-FR",
    },
    {
      languages: ["pt-BR", "es-MX"],
      title: "Buscar no 6529",
      placeholder: "Pesquisar mensagens",
      idle: "Pronto para pesquisar",
      lang: "pt-BR",
    },
    {
      languages: ["en-GB"],
      title: SITE_SEARCH_DIALOG_TITLE,
      placeholder: "Search messages",
      idle: "Ready to search",
      lang: "en-US",
    },
  ])(
    "marks the rendered message-search language inside $title",
    async ({ languages, title, placeholder, idle, lang }) => {
      const preferences = jest
        .spyOn(globalThis.navigator, "languages", "get")
        .mockReturnValue(languages);
      try {
        useLocalPreferenceMock.mockReturnValue(["MESSAGES", jest.fn()]);
        const user = userEvent.setup();
        render(<HeaderSearchButton wave={null} />);
        await user.click(await screen.findByRole("button", { name: title }));
        expect(
          await screen.findByRole("dialog", { name: title })
        ).toHaveAttribute("lang", languages[0]);
        const input = screen.getByPlaceholderText(placeholder);
        expect(input.closest("[lang]")).toHaveAttribute("lang", lang);
        expect(screen.getByText(idle).closest("[lang]")).toHaveAttribute(
          "lang",
          lang
        );
      } finally {
        preferences.mockRestore();
      }
    }
  );

  it("names the search and announces pending queries in Brazilian Portuguese", async () => {
    const preferences = jest
      .spyOn(globalThis.navigator, "languages", "get")
      .mockReturnValue(["pt-BR", "en-US"]);
    try {
      const user = userEvent.setup();
      render(<HeaderSearchButton wave={null} />);
      const trigger = await screen.findByRole("button", {
        name: "Buscar no 6529",
      });
      expect(trigger).toHaveAttribute("lang", "pt-BR");
      await user.click(trigger);
      const dialog = await screen.findByRole("dialog", {
        name: "Buscar no 6529",
      });
      expect(dialog).toHaveAttribute("lang", "pt-BR");
      const input = screen.getByRole("combobox", { name: "Buscar no 6529" });
      await waitFor(() => expect(input).toHaveFocus());
      expect(input).toHaveAccessibleDescription(
        "Digite pelo menos 3 caracteres para buscar no 6529.io."
      );
      // JSDOM mounts both orientations without applying responsive CSS.
      const tabLists = screen.getAllByRole("tablist", {
        name: "Tipo de resultado",
      });
      expect(tabLists).toHaveLength(2);
      await user.type(input, "te");
      expect(screen.getByRole("status")).toHaveTextContent("mais 1 caractere");
      await user.type(input, "ste");
      expect(screen.getByRole("status")).toHaveTextContent(
        'Buscando por "teste"'
      );
      const tabs = screen.getAllByRole("tab", {
        name: "Todos",
        selected: true,
      });
      expect(tabs).toHaveLength(2);
      for (const tab of tabs) {
        expect(tab).toHaveAccessibleDescription("Buscando...");
      }
      expect(tabs[0]?.getAttribute("aria-describedby")).not.toBe(
        tabs[1]?.getAttribute("aria-describedby")
      );
      await user.click(screen.getByRole("button", { name: "Limpar busca" }));
      await waitFor(() => expect(input).toHaveFocus());
      expect(input).toHaveValue("");
      expect(screen.getByRole("status")).toHaveTextContent(
        "Comece a digitar para buscar no 6529.io"
      );
      await user.click(screen.getByRole("button", { name: "Fechar busca" }));
      await waitFor(() => expect(trigger).toHaveFocus());
    } finally {
      preferences.mockRestore();
    }
  });

  it("keeps focus trapped within the modal while it is open", async () => {
    const user = userEvent.setup();
    render(<HeaderSearchButton wave={null} />);

    const trigger = screen.getByRole("button", { name: /search/i });
    await user.click(trigger);

    const input = await screen.findByPlaceholderText(SITE_SEARCH_PLACEHOLDER);
    await waitFor(() => expect(input).toHaveFocus());

    await screen.findByRole("dialog", { name: SITE_SEARCH_DIALOG_TITLE });
    expect(input).not.toHaveAttribute("required");
    const modalRoot = document.body.querySelector(
      ".tailwind-scope.tw-cursor-default.tw-relative.tw-z-1000"
    ) as HTMLElement | null;
    expect(modalRoot).not.toBeNull();

    for (let i = 0; i < 6; i += 1) {
      await user.tab();
      const activeElement = document.activeElement as HTMLElement | null;
      expect(activeElement).not.toBe(trigger);
      expect(activeElement).not.toBe(document.body);
      expect(activeElement && modalRoot?.contains(activeElement)).toBe(true);
    }

    await user.tab({ shift: true });
    const activeElement = document.activeElement as HTMLElement | null;
    expect(activeElement).not.toBe(trigger);
    expect(activeElement).not.toBe(document.body);
    expect(activeElement && modalRoot?.contains(activeElement)).toBe(true);
  });

  it("returns focus to the trigger button when the modal closes", async () => {
    const user = userEvent.setup();
    render(<HeaderSearchButton wave={null} />);

    const trigger = screen.getByRole("button", { name: /search/i });
    await user.click(trigger);

    const closeButton = await screen.findByRole("button", {
      name: /close search/i,
    });
    await user.click(closeButton);

    await waitFor(() => {
      expect(
        screen.queryByPlaceholderText(SITE_SEARCH_PLACEHOLDER)
      ).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });

    await user.keyboard("[Space]");

    await screen.findByPlaceholderText(SITE_SEARCH_PLACEHOLDER);

    expect(escapeHandler).not.toBeNull();

    act(() => {
      escapeHandler?.();
    });

    await waitFor(() => {
      expect(
        screen.queryByPlaceholderText(SITE_SEARCH_PLACEHOLDER)
      ).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });
  });
});
