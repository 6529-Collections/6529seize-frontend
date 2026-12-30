import HeaderSearchModalItem, {
  isHeaderSearchWaveDirectMessage,
  type HeaderSearchModalItemType,
  type HeaderSearchWave,
} from "@/components/header/header-search/HeaderSearchModalItem";
import { MEMES_CONTRACT } from "@/constants/constants";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { MessageLocale } from "@/i18n/locales";
import type { SidebarWave } from "@/types/waves.types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";

const useHoverDirty = jest.fn();

jest.mock("react-use", () => ({
  useHoverDirty: (...args: any[]) => useHoverDirty(...args),
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    isApp: false,
    isMobileDevice: false,
    hasTouchScreen: false,
  })),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    onClick,
    role,
    lang,
  }: React.ComponentProps<"a">) => (
    <a href={href} onClick={onClick} role={role} lang={lang} data-testid="link">
      {children}
    </a>
  ),
}));

const mockUsePathname = jest.fn();
const mockUseSearchParams = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useSearchParams: () => mockUseSearchParams(),
}));

const getProfileTargetRouteMock = jest.fn(() => "/profile-route");

jest.mock("@/helpers/Helpers", () => ({
  cicToType: (n: number) => `type${n}`,
  formatNumberWithCommas: (n: number) => `formatted-${n}`,
  getProfileTargetRoute: () => getProfileTargetRouteMock(),
}));

jest.mock(
  "@/components/header/header-search/HeaderSearchModalItemMedia",
  () => ({
    __esModule: true,
    default: (props: any) => (
      <div data-testid="media">{JSON.stringify(props)}</div>
    ),
  })
);

beforeEach(() => {
  globalThis.matchMedia = jest.fn().mockReturnValue({
    matches: true,
    addListener: jest.fn(),
    removeListener: jest.fn(),
  });
  jest.clearAllMocks();
});

const publicWaveScope = { group: null };

const createWaveResult = (overrides: Record<string, unknown> = {}): ApiWave =>
  ({
    id: "wave1",
    name: "Wave 1",
    picture: "pic.png",
    serial_no: 2,
    chat: {
      scope: publicWaveScope,
    },
    wave: {
      admin_group: publicWaveScope,
    },
    ...overrides,
  }) as ApiWave;

const renderComponent = (
  content: HeaderSearchModalItemType,
  searchValue: string,
  isSelected: boolean,
  options: {
    readonly locale?: MessageLocale;
    readonly onWaveSelect?: ((wave: HeaderSearchWave) => void) | undefined;
  } = {}
) => {
  const onClose = jest.fn();
  const onHover = jest.fn();
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <HeaderSearchModalItem
        content={content}
        locale={options.locale ?? "en-US"}
        searchValue={searchValue}
        isSelected={isSelected}
        onHover={onHover}
        onClose={onClose}
        {...(options.onWaveSelect
          ? { onWaveSelect: options.onWaveSelect }
          : {})}
      />
    </QueryClientProvider>
  );
  return { onClose, onHover };
};

describe("HeaderSearchModalItem", () => {
  it("renders profile item and handles interactions", () => {
    useHoverDirty.mockReturnValue(true);
    mockUsePathname.mockReturnValue("/profile-route");
    const profile: any = {
      handle: "alice",
      wallet: "0x1",
      display: "Alice",
      level: 1,
      cic_rating: 2,
      tdh: 10,
    };
    const { onClose, onHover } = renderComponent(profile, "ali", false);
    const link = screen.getByTestId("link");
    fireEvent.mouseEnter(link.parentElement!);
    expect(onHover).not.toHaveBeenCalled();
    fireEvent.pointerMove(link.parentElement!, { pointerType: "mouse" });
    expect(onHover).toHaveBeenCalledWith(true);
    expect(link).toHaveAttribute("href", "/profile-route");
    expect(screen.getByText("ali").tagName).toBe("MARK");
    expect(link.textContent).toContain("alice");
    expect(screen.getByText(/TDH: 10 - Level: 1/i)).toBeInTheDocument();
    fireEvent.click(link);
    expect(onClose).toHaveBeenCalled();
  });

  it("localizes profile statistics and floors TDH before formatting", () => {
    renderComponent(
      {
        profile_id: null,
        handle: "alice",
        normalised_handle: "alice",
        primary_wallet: null,
        wallet: "0x1",
        display: "Alice",
        pfp: null,
        level: 12,
        cic_rating: 2,
        tdh: 12345.9,
      },
      "ali",
      false,
      { locale: "pt-BR" }
    );

    expect(screen.getByText("TDH: 12.345 - Nível: 12")).toHaveAttribute(
      "lang",
      "pt-BR"
    );
  });

  it("renders nft item with collection path", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/the-memes/1");
    const nft: any = {
      id: 1,
      name: "Meme",
      contract: MEMES_CONTRACT.toLowerCase(),
      icon_url: "",
      thumbnail_url: "",
      image_url: "",
    };
    const { onClose, onHover } = renderComponent(nft, "me", false);
    expect(onHover).not.toHaveBeenCalled();
    const link = screen.getByTestId("link");
    expect(link).toHaveAttribute("href", "/the-memes/1");
    expect(link.textContent).toContain("Meme");
    expect(link.textContent).toContain("The Memes #1");
    expect(screen.getByTestId("media").textContent).toContain('"nft"');
    fireEvent.click(link);
    expect(onClose).toHaveBeenCalled();
  });

  it("renders wave item and uses query to build path", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/waves");
    mockUseSearchParams.mockReturnValue({
      get: jest.fn((key: string) => (key === "wave" ? "other" : null)),
    });
    const wave = createWaveResult();
    renderComponent(wave, "wave", false);
    const link = screen.getByTestId("link");
    expect(link).toHaveAttribute("href", "/waves/wave1");
    expect(link.textContent).toContain("Wave 1");
    expect(link.textContent).toContain("Wave #2");
    expect(screen.getByTestId("media").textContent).toContain("pic.png");
  });

  it("renders lightweight wave search results as waves", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/waves");
    const wave = {
      id: "lightweight-wave",
      name: "Network Museum SAFE Signers",
      type: "CHAT",
      picture: null,
      isDirectMessage: false,
      creator: {
        handle: "museum",
        primary_address: "0x1",
      },
    } as SidebarWave;

    renderComponent(wave, "signers", false);

    const link = screen.getByTestId("link");
    expect(link).toHaveAttribute("href", "/waves/lightweight-wave");
    expect(link.textContent).toContain("Network Museum SAFE Signers");
    expect(link.textContent).toContain("by museum");
    expect(isHeaderSearchWaveDirectMessage(wave)).toBe(false);
  });

  it.each([
    ["en-US", "by museum"],
    ["en-GB", "by museum"],
    ["fr-FR", "par museum"],
    ["es-ES", "por museum"],
    ["de-DE", "von museum"],
  ] as const)("localizes wave attribution in %s", (locale, attribution) => {
    renderComponent(
      createWaveResult({ author: { handle: "museum" } }),
      "wave",
      false,
      { locale }
    );
    expect(screen.getByTestId("link")).toHaveTextContent(attribution);
  });

  it("selects wave results through the active wave handler", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/waves/parent-wave");
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
    const onWaveSelect = jest.fn();
    const wave = createWaveResult({
      id: "subwave-1",
      name: "Subwave 1",
      picture: null,
    });

    const { onClose } = renderComponent(wave, "subwave", false, {
      onWaveSelect,
    });

    const link = screen.getByTestId("link");
    expect(link).toHaveAttribute("href", "/waves/subwave-1");
    fireEvent.click(link);
    expect(onWaveSelect).toHaveBeenCalledWith(wave);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps modified wave result clicks as regular links", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/waves/parent-wave");
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
    const onWaveSelect = jest.fn();
    const wave = createWaveResult({
      id: "subwave-1",
      name: "Subwave 1",
      picture: null,
    });

    const { onClose } = renderComponent(wave, "subwave", false, {
      onWaveSelect,
    });

    fireEvent.click(screen.getByTestId("link"), { metaKey: true });
    expect(onWaveSelect).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("handles wave direct-message detection defensively", () => {
    expect(isHeaderSearchWaveDirectMessage({} as ApiWave)).toBe(false);
  });

  it("announces the supplied page and breadcrumb languages independently", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/");
    renderComponent(
      {
        type: "PAGE",
        title: "Estado de la red",
        href: "/network/health",
        breadcrumbs: ["Acerca de", "Red y reputación"],
        titleLocale: "es-ES",
        breadcrumbLocale: "es-ES",
      },
      "",
      false,
      { locale: "es-ES" }
    );
    const link = screen.getByRole("option");
    expect(link).toHaveAttribute("href", "/network/health");
    expect(link).toHaveAttribute("lang", "es-ES");
    expect(screen.getByText("Acerca de • Red y reputación")).toHaveAttribute(
      "lang",
      "es-ES"
    );
  });

  it("labels an English fallback inside a translated breadcrumb trail", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/");
    renderComponent(
      {
        type: "PAGE",
        title: "Craft Claims",
        href: "/drop-forge/craft",
        breadcrumbs: ["Acerca de", "Drop Forge"],
        titleLocale: "en-US",
        breadcrumbLocale: "es-ES",
        subsectionLocale: "en-US",
      },
      "",
      false,
      { locale: "es-ES" }
    );
    expect(screen.getByRole("option")).toHaveAttribute("lang", "en-US");
    const crumb = screen.getByText("Drop Forge");
    expect(crumb).toHaveAttribute("lang", "en-US");
    expect(crumb.parentElement).toHaveAttribute("lang", "es-ES");
    expect(crumb.parentElement).toHaveTextContent("Acerca de • Drop Forge");
  });

  it("renders the page option as its canonical link with breadcrumbs", () => {
    useHoverDirty.mockReturnValue(false);
    mockUsePathname.mockReturnValue("/safe-collecting/faq");
    const PageIcon = ({ className }: { className?: string | undefined }) => (
      <div data-testid="page-icon" className={className} />
    );
    const page: any = {
      type: "PAGE",
      title: "FAQ",
      href: "/safe-collecting/faq",
      breadcrumbs: ["Tools", "Safe Collecting"],
      icon: PageIcon,
    };
    renderComponent(page, "delegation", false, { locale: "fr-FR" });
    const link = screen.getByRole("option");
    expect(link).toHaveAttribute("lang", "en-US");
    expect(link.tagName).toBe("A");
    expect(link.querySelector("a")).toBeNull();
    expect(link).toHaveAttribute("href", "/safe-collecting/faq");
    expect(link.textContent).toContain("FAQ");
    expect(link.textContent).toContain("Tools • Safe Collecting");
    expect(screen.getByTestId("page-icon")).toBeInTheDocument();
  });
});
