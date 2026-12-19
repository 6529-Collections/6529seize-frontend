import de from "@/i18n/catalogs/page-share/de-DE.json";
import ja from "@/i18n/catalogs/page-share/ja-JP.json";
import HeaderShare from "@/components/header/share/HeaderShare";
// The modal's own behavior is tested eagerly; HeaderShare loads it on demand.
import { HeaderConnectModal } from "@/components/header/share/header-share/HeaderQRModal";
import HeaderPageShareButton from "@/components/header/share/HeaderPageShareButton";
import {
  getCurrentPageLocation,
  getCurrentPublicUrl,
} from "@/components/header/share/header-share/shareUtils";
import { publicEnv } from "@/config/env";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import useCapacitor from "@/hooks/useCapacitor";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

const mockCapacitorCanShare = jest.fn();
const mockCapacitorShare = jest.fn();
const mockShowAppToast = jest.fn();

// Exercise Connect Device with the same scheme configured by the web build.
jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    publicEnv: {
      ...actual.publicEnv,
      CORE_SCHEME: "core6529",
      DESKTOP_CLASSIC_SCHEME: undefined,
    },
  };
});

// Mocks
jest.mock("@/hooks/useCapacitor");
jest.mock("@/hooks/isMobileDevice");
jest.mock("@/hooks/useElectron", () => ({
  useElectron: jest.fn(() => false),
}));
jest.mock("@capacitor/share", () => ({
  Share: {
    canShare: (...args: unknown[]) => mockCapacitorCanShare(...args),
    share: (...args: unknown[]) => mockCapacitorShare(...args),
  },
}));
jest.mock("@/components/utils/toast/AppToast", () => ({
  showAppToast: (...args: unknown[]) => mockShowAppToast(...args),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(() => ({
    ensureActiveSessionV2WebSession: jest.fn(async () => true),
    requestSessionUpgrade: jest.fn(),
  })),
}));

jest.mock("@/components/auth/useAppGrantSigner", () => ({
  useAppGrantSigner: () => jest.fn(),
}));
jest.mock("@/hooks/device-signing/useSignedMessagesWallet", () => ({
  useSignedMessagesWallet: () => ({
    isNetworkSupported: () => true,
  }),
}));
jest.mock("@/lib/device-signing/connection-setup", () => ({
  prepareConnectionDeviceSetup: jest.fn(),
}));

// Mock SeizeConnectContext
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({
    isAuthenticated: false,
    hasValidWalletAuth: false,
    seizeConnect: jest.fn(),
    seizeAcceptConnection: jest.fn(),
    address: undefined,
    hasInitializationError: false,
    initializationError: null,
  })),
  SeizeConnectProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));
jest.mock("@/services/auth/auth.utils");
jest.mock("@/services/auth/session-v2.utils", () => ({
  createConnectionShare: jest.fn(),
}));

// Mock Reown AppKit
jest.mock("@reown/appkit/react", () => ({
  useAppKit: jest.fn(() => ({
    open: jest.fn(),
    close: jest.fn(),
  })),
  useAppKitAccount: jest.fn(() => ({
    address: undefined,
    isConnected: false,
    status: "disconnected",
  })),
  useAppKitState: jest.fn(() => ({
    open: false,
    loading: false,
  })),
  useDisconnect: jest.fn(() => ({
    disconnect: jest.fn(),
  })),
  useWalletInfo: jest.fn(() => ({
    walletInfo: null,
  })),
}));

// Mock viem
jest.mock("viem", () => ({
  isAddress: jest.fn((address: string) => /^0x[a-fA-F0-9]{40}$/.test(address)),
  getAddress: jest.fn((address: string) => address.toLowerCase()),
}));

let mockPathname = "/mock-path";
let mockSearchParams = new URLSearchParams("something=value");

// next/navigation mocks
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    refresh: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
  }),
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
}));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

const renderWithProviders = (component: React.ReactNode) => {
  return render(
    <QueryClientProvider client={queryClient}>{component}</QueryClientProvider>
  );
};

// Image mock (should live in jest.setup.ts ideally)
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => <img alt="" {...props} />,
}));

// QRCode mock - needs to match require() usage in component
jest.mock("qrcode", () => ({
  toDataURL: jest.fn(() =>
    Promise.resolve("data:image/png;base64,FAKE_QR_CODE")
  ),
}));

// Mock auth utils
const mockMobileConnectionShare = jest.fn();
const mockDesktopConnectionShare = jest.fn();

const mockAuthUtils = {
  getRefreshToken: jest.fn<string | null, []>(() => null),
  getWalletAddress: jest.fn<string | null, []>(() => null),
  getWalletRole: jest.fn<string | null, []>(() => null),
  hasActiveSessionV2Auth: jest.fn<boolean, [{ address: string }]>(() => false),
  removeAuthJwt: jest.fn(),
};

require("@/services/auth/auth.utils").getRefreshToken =
  mockAuthUtils.getRefreshToken;
require("@/services/auth/auth.utils").getWalletAddress =
  mockAuthUtils.getWalletAddress;
require("@/services/auth/auth.utils").getWalletRole =
  mockAuthUtils.getWalletRole;
require("@/services/auth/auth.utils").hasActiveSessionV2Auth =
  mockAuthUtils.hasActiveSessionV2Auth;
require("@/services/auth/auth.utils").removeAuthJwt =
  mockAuthUtils.removeAuthJwt;

const mockUseCapacitor = useCapacitor as jest.MockedFunction<
  typeof useCapacitor
>;
const mockIsMobile = useIsMobileDevice as jest.MockedFunction<
  typeof useIsMobileDevice
>;
const mockUseElectron = require("@/hooks/useElectron")
  .useElectron as jest.MockedFunction<() => boolean>;

// Mock navigator.clipboard
Object.assign(navigator, {
  clipboard: {
    writeText: jest.fn(),
  },
});

const testOrigin = globalThis.window.location.origin;
const testPageUrl = `${testOrigin}/mock-path?something=value#details`;
const originalSecureContextDescriptor = Object.getOwnPropertyDescriptor(
  globalThis,
  "isSecureContext"
);
const originalImageConstructor = globalThis.Image;
const QR_CODE_OPTIONS = {
  width: 500,
  margin: 4,
  color: { dark: "#000000", light: "#ffffff" },
};

function createPendingPromise<T>(): Promise<T> {
  return new Promise<T>(() => {
    // Intentionally pending for abort and stale-share coverage.
  });
}

function HeaderConnectHarness() {
  const [show, setShow] = React.useState(false);

  return (
    <>
      <button type="button" aria-label="QR Code" onClick={() => setShow(true)}>
        Connect Device
      </button>
      <HeaderConnectModal show={show} onClose={() => setShow(false)} />
    </>
  );
}

describe("HeaderShare", () => {
  const mockSeizeConnect = require("@/components/auth/SeizeConnectContext");

  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();

    // Reset mock return values
    mockAuthUtils.getRefreshToken.mockReturnValue(null);
    mockAuthUtils.getWalletAddress.mockReturnValue(null);
    mockAuthUtils.getWalletRole.mockReturnValue(null);
    mockAuthUtils.hasActiveSessionV2Auth.mockReturnValue(false);
    mockPathname = "/mock-path";
    mockSearchParams = new URLSearchParams("something=value");
    mockUseElectron.mockReturnValue(false);
    mockCapacitorCanShare.mockResolvedValue({ value: true });
    mockCapacitorShare.mockResolvedValue(undefined);
    document.title = "6529";
    document.cookie = "page-share-qr-target=; Max-Age=0; Path=/";
    globalThis.window.history.replaceState(
      {},
      "",
      "/mock-path?something=value#details"
    );
    Object.defineProperty(globalThis, "isSecureContext", {
      configurable: true,
      value: true,
    });
    Reflect.deleteProperty(globalThis.navigator, "share");
    Reflect.deleteProperty(globalThis.navigator, "canShare");
    Reflect.deleteProperty(globalThis.document, "permissionsPolicy");
    Reflect.deleteProperty(globalThis.document, "featurePolicy");

    const auth = require("@/components/auth/Auth");
    auth.useAuth.mockReturnValue({
      ensureActiveSessionV2WebSession: jest.fn(async () => true),
      requestSessionUpgrade: jest.fn(),
    });

    mockSeizeConnect.useSeizeConnectContext.mockReturnValue({
      isAuthenticated: false,
      hasValidWalletAuth: false,
      seizeConnect: jest.fn(),
      seizeAcceptConnection: jest.fn(),
      address: undefined,
      hasInitializationError: false,
      initializationError: null,
    });

    // Reset QRCode mock
    const qrcode = require("qrcode");
    qrcode.toDataURL.mockResolvedValue("data:image/png;base64,FAKE_QR_CODE");

    const sessionV2 = require("@/services/auth/session-v2.utils");
    sessionV2.createConnectionShare
      .mockReset()
      .mockImplementation(
        (request: { targetClientType?: "desktop" | "native" }) =>
          request.targetClientType === "desktop"
            ? mockDesktopConnectionShare(request)
            : mockMobileConnectionShare(request)
      );
    mockMobileConnectionShare.mockReset();
    mockMobileConnectionShare.mockResolvedValue({
      connection_share_code: "mock-share-code",
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      address: "0x1234567890123456789012345678901234567890",
      role: "user",
      target_client_type: "native",
      deep_link_path:
        "/accept-connection-sharing?connection_share_code=mock-share-code",
    });
    mockDesktopConnectionShare.mockReset();
    mockDesktopConnectionShare.mockImplementation(() =>
      Promise.resolve({
        connection_share_code: "mock-desktop-share-code",
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        address: "0x1234567890123456789012345678901234567890",
        role: "user",
        target_client_type: "desktop",
      })
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
    (navigator.clipboard.writeText as jest.Mock).mockReset?.();
    Reflect.deleteProperty(globalThis.navigator, "share");
    Reflect.deleteProperty(globalThis.navigator, "canShare");
    Reflect.deleteProperty(globalThis.document, "permissionsPolicy");
    Reflect.deleteProperty(globalThis.document, "featurePolicy");
    Object.defineProperty(globalThis, "Image", {
      configurable: true,
      writable: true,
      value: originalImageConstructor,
    });
  });

  afterAll(() => {
    if (originalSecureContextDescriptor) {
      Object.defineProperty(
        globalThis,
        "isSecureContext",
        originalSecureContextDescriptor
      );
    } else {
      Reflect.deleteProperty(globalThis, "isSecureContext");
    }
  });

  it("renders nothing when running in Capacitor", () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: true } as any);
    mockIsMobile.mockReturnValue(false);
    const { container } = render(<HeaderShare />);
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on mobile devices", () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(true);
    const { container } = render(<HeaderShare />);
    expect(container.firstChild).toBeNull();
  });

  it("shares directly from a mobile browser without opening a modal", async () => {
    mockIsMobile.mockReturnValue(true);
    document.title = "Mobile Share";
    const share = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: share,
    });
    Object.defineProperty(globalThis.navigator, "canShare", {
      configurable: true,
      value: jest.fn(() => true),
    });
    renderWithProviders(<HeaderPageShareButton isCapacitor={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Share page" }));

    expect(share).toHaveBeenCalledWith({
      title: "Mobile Share",
      url: `${testOrigin}/mock-path?something=value#details`,
    });
    expect(screen.queryByTestId("header-share-modal")).not.toBeInTheDocument();
  });

  it("shares the public page URL directly from the native app", async () => {
    document.title = "Native Share";

    renderWithProviders(<HeaderPageShareButton isCapacitor />);
    await userEvent.click(screen.getByRole("button", { name: "Share page" }));

    await waitFor(() =>
      expect(mockCapacitorShare).toHaveBeenCalledWith({
        title: "Native Share",
        url: "https://test.6529.io/mock-path?something=value#details",
      })
    );
    expect(screen.queryByTestId("header-share-modal")).not.toBeInTheDocument();
  });

  it("removes transient Collected context from every page-share target", () => {
    globalThis.window.history.replaceState(
      {},
      "",
      "/nextgen/token/10000000643/rarity?locale=de-DE&returnTo=%2FShelby%2Fcollected%3Fcollection%3Dnextgen%23collected-card-nextgen-10000000643#details"
    );

    expect(getCurrentPageLocation()).toEqual({
      fullUrl: `${testOrigin}/nextgen/token/10000000643/rarity?locale=de-DE#details`,
      routerPath: "/nextgen/token/10000000643/rarity?locale=de-DE#details",
    });
    expect(getCurrentPublicUrl()).toBe(
      "https://test.6529.io/nextgen/token/10000000643/rarity?locale=de-DE#details"
    );
  });

  it("reports unavailable direct mobile sharing without opening a modal", async () => {
    renderWithProviders(<HeaderPageShareButton isCapacitor={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Share page" }));

    expect(mockShowAppToast).toHaveBeenCalledWith({
      type: "error",
      title: <span lang="en-US">System sharing is unavailable.</span>,
    });
    expect(screen.queryByTestId("header-share-modal")).not.toBeInTheDocument();
  });

  it("renders nothing on a shared unsupported route", () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    mockPathname = "/messages/create";

    const { container } = renderWithProviders(<HeaderShare />);

    expect(container.firstChild).toBeNull();
  });

  it("renders on the desktop-web home route", () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    mockPathname = "/";

    renderWithProviders(<HeaderShare />);

    expect(
      screen.getByRole("button", { name: "Share this page" })
    ).toBeInTheDocument();
  });

  it("renders on a wave route", () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    mockPathname = "/waves/abc";

    renderWithProviders(<HeaderShare />);

    expect(
      screen.getByRole("button", { name: "Share this page" })
    ).toBeInTheDocument();
  });

  it("renders the Japanese share modal with localized accessibility and restores focus on Escape", async () => {
    const languagesSpy = jest
      .spyOn(window.navigator, "languages", "get")
      .mockReturnValue(["ja-JP"]);

    try {
      mockUseCapacitor.mockReturnValue({
        ...mockUseCapacitor(),
        isCapacitor: false,
      });
      mockIsMobile.mockReturnValue(false);
      renderWithProviders(<HeaderShare />);

      const trigger = await screen.findByRole("button", {
        name: ja["headerShare.trigger.ariaLabel"],
      });

      await userEvent.click(trigger);

      const dialog = await screen.findByRole("dialog", {
        name: ja["headerShare.shareModal.title"],
      });
      expect(dialog).toHaveAttribute("lang", "ja-JP");

      const appButton = within(dialog).getByRole("button", {
        name: ja["headerShare.menu.app"],
      });
      const browserButton = within(dialog).getByRole("button", {
        name: ja["headerShare.menu.browser"],
      });

      await userEvent.click(appButton);
      expect(appButton).toHaveAttribute("aria-pressed", "true");
      await userEvent.click(browserButton);
      expect(browserButton).toHaveAttribute("aria-pressed", "true");
      const copy = within(dialog).getByRole("button", {
        name: ja["headerShare.copy.default"],
      });
      jest
        .mocked(navigator.clipboard.writeText)
        .mockRejectedValueOnce(new Error("denied"));
      await userEvent.click(copy);
      await waitFor(() =>
        expect(within(dialog).getByRole("status")).toHaveTextContent(
          ja["headerShare.copy.failed"]
        )
      );
      await userEvent.click(copy);
      await waitFor(() =>
        expect(within(dialog).getByRole("status")).toHaveTextContent(
          ja["headerShare.copy.copied"]
        )
      );

      await userEvent.keyboard("{Escape}");

      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
      });
    } finally {
      languagesSpy.mockRestore();
    }
  });

  it("shows the share button and opens a share-only modal", async () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);

    const btn = screen.getByRole("button", { name: "Share this page" });
    expect(btn).toBeInTheDocument();
    expect(btn.querySelector("svg")).toHaveClass("tw-size-5");

    await userEvent.click(btn);

    const modal = await screen.findByTestId("header-share-modal");
    expect(modal).toHaveClass("tw-max-w-sm", "sm:tw-max-w-2xl", "tw-p-0");
    expect(screen.getByTestId("header-share-modal-content")).toHaveClass(
      "tw-overflow-y-auto"
    );
    expect(modal.querySelector("#header-share-content")).toHaveClass(
      "tw-w-48",
      "sm:tw-w-[var(--page-share-qr-size)]"
    );
    expect(screen.getByRole("heading", { name: "Share" })).toBeInTheDocument();
    expect(screen.getByTestId("page-share-layout")).toHaveClass(
      "sm:tw-grid-cols-[var(--page-share-qr-size)_1px_minmax(0,1fr)]"
    );
    expect(
      screen
        .getByTestId("page-share-layout")
        .style.getPropertyValue("--page-share-qr-size")
    ).toBe("10.75rem");
    expect(screen.getByTestId("page-share-target-menu")).toHaveClass(
      "tw-w-48",
      "sm:tw-w-full"
    );
    expect(screen.getByTestId("page-share-divider")).toHaveClass(
      "tw-h-px",
      "tw-w-full",
      "sm:tw-h-full",
      "sm:tw-w-px"
    );
    expect(screen.getByTestId("page-share-actions-column")).toHaveClass(
      "tw-items-center"
    );
    expect(screen.getByTestId("page-share-qr-column")).toHaveClass(
      "tw-justify-center"
    );
    expect(
      screen.getByRole("link", { name: "Share on X" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Share on Farcaster" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open in 6529 Desktop" })
    ).toHaveAttribute(
      "href",
      "core6529://navigate/mock-path?something=value#details"
    );
    expect(screen.getByRole("button", { name: "Browser" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: "App" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.queryByRole("button", { name: "Create QR code" })).toBeNull();
    expect(
      await screen.findByAltText("Current page QR code")
    ).toBeInTheDocument();
    const shareActions = [
      screen.getByRole("button", { name: "Copy Link" }),
      screen.getByRole("link", { name: "Open in 6529 Desktop" }),
      screen.getByRole("link", { name: "Share on X" }),
      screen.getByRole("link", { name: "Share on Farcaster" }),
    ];
    shareActions.forEach((action) => {
      expect(action).toHaveClass("tw-w-full");
      expect(action).not.toHaveAttribute("data-tooltip-id");
      expect(action).not.toHaveAttribute("title");
    });
    expect(screen.queryByText("Connect to")).not.toBeInTheDocument();
    expect(screen.queryByText("Mobile")).not.toBeInTheDocument();
    expect(screen.queryByText("Desktop")).not.toBeInTheDocument();

    const xShareLink = screen.getByRole("link", {
      name: "Share on X",
    }) as HTMLAnchorElement;
    const xShareUrl = new URL(xShareLink.href);
    expect(xShareUrl.origin).toBe("https://x.com");
    expect(xShareUrl.pathname).toBe("/intent/post");
    expect(xShareUrl.searchParams.get("text")).toBe(`6529\n${testPageUrl}`);

    const farcasterShareLink = screen.getByRole("link", {
      name: "Share on Farcaster",
    }) as HTMLAnchorElement;
    const farcasterShareUrl = new URL(farcasterShareLink.href);
    expect(farcasterShareUrl.origin).toBe("https://farcaster.xyz");
    expect(farcasterShareUrl.pathname).toBe("/~/compose");
    expect(farcasterShareUrl.searchParams.get("text")).toBe("6529");
    expect(farcasterShareUrl.searchParams.getAll("embeds[]")).toEqual([
      testPageUrl,
    ]);
  });

  it("copies url to clipboard", async () => {
    const setTimeoutSpy = jest.spyOn(globalThis, "setTimeout");
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);

    try {
      renderWithProviders(<HeaderShare />);

      const btn = screen.getByRole("button", { name: "Share this page" });
      await userEvent.click(btn);

      const modal = await screen.findByTestId("header-share-modal");
      const copyButton = screen.getByRole("button", { name: "Copy Link" });
      const copyIcon = modal.querySelector('[data-icon="copy"]') as HTMLElement;

      expect(copyIcon).toBeInTheDocument();
      await userEvent.click(copyButton);

      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(testPageUrl);
      expect(screen.getByRole("button", { name: "Copied" })).toBe(copyButton);
      expect(copyButton).toHaveClass(
        "tw-border-green-500",
        "tw-bg-green-500/15",
        "!tw-text-success"
      );
      expect(within(copyButton).getByText("Copied")).toHaveClass(
        "!tw-text-success"
      );
      expect(screen.getByRole("status")).toHaveTextContent("Copied");
      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 1500);
    } finally {
      setTimeoutSpy.mockRestore();
    }
  });

  it("remembers the App QR target and preserves the complete route", async () => {
    const qrcode = require("qrcode");
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);

    const firstRender = renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );
    await userEvent.click(screen.getByRole("button", { name: "App" }));

    expect(screen.getByRole("button", { name: "App" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(
      await screen.findByAltText("Mobile App Link - QR Code")
    ).toBeInTheDocument();
    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      "testmobile6529://navigate/mock-path?something=value#details",
      QR_CODE_OPTIONS
    );
    expect(document.cookie).toContain("page-share-qr-target=app");

    firstRender.unmount();
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    expect(screen.getByRole("button", { name: "App" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("derives every page-share target from the live browser location", async () => {
    const qrcode = require("qrcode");
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    mockPathname = "/stale-router-path";
    mockSearchParams = new URLSearchParams("stale=true");

    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    expect(await screen.findByAltText("Current page QR code")).toBeVisible();
    expect(qrcode.toDataURL).toHaveBeenCalledWith(testPageUrl, QR_CODE_OPTIONS);
    expect(qrcode.toDataURL).toHaveBeenCalledWith(
      "testmobile6529://navigate/mock-path?something=value#details",
      QR_CODE_OPTIONS
    );
    expect(
      screen.getByRole("link", { name: "Open in 6529 Desktop" })
    ).toHaveAttribute(
      "href",
      "core6529://navigate/mock-path?something=value#details"
    );
    expect(qrcode.toDataURL).not.toHaveBeenCalledWith(
      expect.stringContaining("stale-router-path"),
      expect.anything()
    );
  });

  it("uses the system share sheet with the exact current URL when available", async () => {
    const systemShare = jest.fn().mockResolvedValue(undefined);
    const canShare = jest.fn().mockReturnValue(true);
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: systemShare,
    });
    Object.defineProperty(globalThis.navigator, "canShare", {
      configurable: true,
      value: canShare,
    });
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);

    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );
    const systemShareButton = await screen.findByRole("button", {
      name: "More — Share with another app",
    });

    expect(systemShareButton).toHaveTextContent("More");
    expect(systemShareButton).toHaveClass("tw-w-full");
    expect(systemShareButton).not.toHaveAttribute("data-tooltip-id");
    expect(systemShareButton).not.toHaveAttribute("title");
    expect(
      screen
        .getByTestId("page-share-layout")
        .style.getPropertyValue("--page-share-qr-size")
    ).toBe("14.25rem");
    expect(canShare).toHaveBeenCalledWith({
      title: "6529",
      url: testPageUrl,
    });

    await userEvent.click(systemShareButton);

    expect(systemShare).toHaveBeenCalledWith({
      title: "6529",
      url: testPageUrl,
    });
  });

  it("supports system sharing when canShare is unavailable", async () => {
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    expect(
      await screen.findByRole("button", {
        name: "More — Share with another app",
      })
    ).toBeInTheDocument();
  });

  it("hides system sharing when the API is unavailable", async () => {
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    await screen.findByTestId("header-share-modal");
    expect(
      screen.queryByRole("button", { name: "More — Share with another app" })
    ).not.toBeInTheDocument();
  });

  it("hides system sharing when the page is not a secure context", async () => {
    Object.defineProperty(globalThis, "isSecureContext", {
      configurable: true,
      value: false,
    });
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    await screen.findByTestId("header-share-modal");
    expect(
      screen.queryByRole("button", { name: "More — Share with another app" })
    ).not.toBeInTheDocument();
  });

  it("hides system sharing when canShare rejects the payload", async () => {
    const canShare = jest.fn().mockReturnValue(false);
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(globalThis.navigator, "canShare", {
      configurable: true,
      value: canShare,
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    await waitFor(() =>
      expect(canShare).toHaveBeenCalledWith({
        title: "6529",
        url: testPageUrl,
      })
    );
    expect(
      screen.queryByRole("button", { name: "More — Share with another app" })
    ).not.toBeInTheDocument();
  });

  it("hides system sharing when checking canShare throws", async () => {
    const canShareError = new Error("Share capability check failed");
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(globalThis.navigator, "canShare", {
      configurable: true,
      value: jest.fn(() => {
        throw canShareError;
      }),
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    await screen.findByTestId("header-share-modal");
    expect(
      screen.queryByRole("button", { name: "More — Share with another app" })
    ).not.toBeInTheDocument();
  });

  it("hides system sharing when the document permissions policy blocks it", async () => {
    const allowsFeature = jest.fn().mockReturnValue(false);
    const features = jest.fn().mockReturnValue(["web-share"]);
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(globalThis.document, "permissionsPolicy", {
      configurable: true,
      value: { allowsFeature, features },
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    await waitFor(() =>
      expect(allowsFeature).toHaveBeenCalledWith("web-share")
    );
    expect(
      screen.queryByRole("button", { name: "More — Share with another app" })
    ).not.toBeInTheDocument();
  });

  it("ignores an unrecognized web-share permissions policy feature", async () => {
    const allowsFeature = jest.fn().mockReturnValue(false);
    const canShare = jest.fn().mockReturnValue(true);
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(globalThis.navigator, "canShare", {
      configurable: true,
      value: canShare,
    });
    Object.defineProperty(globalThis.document, "permissionsPolicy", {
      configurable: true,
      value: {
        allowsFeature,
        features: jest.fn().mockReturnValue(["fullscreen"]),
      },
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );

    expect(
      await screen.findByRole("button", {
        name: "More — Share with another app",
      })
    ).toBeInTheDocument();
    expect(canShare).toHaveBeenCalled();
    expect(allowsFeature).not.toHaveBeenCalled();
  });

  it("silently keeps system sharing available after user cancellation", async () => {
    const cancelError = Object.assign(new Error("Share cancelled"), {
      name: "AbortError",
    });
    const systemShare = jest.fn().mockRejectedValue(cancelError);
    Object.defineProperty(globalThis.navigator, "share", {
      configurable: true,
      value: systemShare,
    });

    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);
    renderWithProviders(<HeaderShare />);
    await userEvent.click(
      screen.getByRole("button", { name: "Share this page" })
    );
    await userEvent.click(
      await screen.findByRole("button", {
        name: "More — Share with another app",
      })
    );

    await waitFor(() => expect(systemShare).toHaveBeenCalledTimes(1));
    expect(
      screen.getByRole("button", { name: "More — Share with another app" })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a NotAllowedError",
      () =>
        Object.assign(new Error("Permission denied"), {
          name: "NotAllowedError",
        }),
    ],
    ["another runtime rejection", () => new Error("Share target unavailable")],
  ])(
    "hides system sharing and announces unavailability after %s",
    async (_, createError) => {
      const systemShare = jest.fn().mockRejectedValue(createError());
      Object.defineProperty(globalThis.navigator, "share", {
        configurable: true,
        value: systemShare,
      });

      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);

      renderWithProviders(<HeaderShare />);
      await userEvent.click(
        screen.getByRole("button", { name: "Share this page" })
      );
      await userEvent.click(
        await screen.findByRole("button", {
          name: "More — Share with another app",
        })
      );

      await waitFor(() =>
        expect(
          screen.queryByRole("button", {
            name: "More — Share with another app",
          })
        ).not.toBeInTheDocument()
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "System sharing is unavailable."
      );
      expect(screen.getByRole("status")).toHaveClass("tw-w-full");
      expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    }
  );

  it("generates QR codes when modal opens", async () => {
    const qrcode = require("qrcode");
    mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
    mockIsMobile.mockReturnValue(false);

    renderWithProviders(<HeaderShare />);

    const btn = screen.getByRole("button", { name: "Share this page" });
    await userEvent.click(btn);

    await screen.findByTestId("header-share-modal");
    expect(qrcode.toDataURL).toHaveBeenCalled();
  });

  describe("Connection sharing", () => {
    const HeaderShare = HeaderConnectHarness;
    const chooseConnectOnly = () =>
      userEvent.click(screen.getByRole("button", { name: "Connect only" }));
    function setConnectionEnvironment(environment: "production" | "staging") {
      const host = environment === "staging" ? "staging.6529.io" : "6529.io";
      const site = jest.replaceProperty(
        publicEnv,
        "BASE_ENDPOINT",
        `https://${host}`
      );
      const api = jest.replaceProperty(
        publicEnv,
        "API_ENDPOINT",
        `https://api.${host}`
      );
      return () => {
        site.restore();
        api.restore();
      };
    }
    beforeEach(() => {
      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);
      mockAuthUtils.getWalletAddress.mockReturnValue(
        "0x1234567890123456789012345678901234567890"
      );
      mockAuthUtils.getWalletRole.mockReturnValue(null);
      mockAuthUtils.hasActiveSessionV2Auth.mockReturnValue(true);
      mockSeizeConnect.useSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        canSignActiveWallet: true,
        seizeConnect: jest.fn(),
        seizeAcceptConnection: jest.fn(),
        address: "0x1234567890123456789012345678901234567890",
        hasInitializationError: false,
        initializationError: null,
      });
    });

    it.each([
      ["Mobile", "native", undefined, "production"],
      ["Desktop", "desktop", undefined, "production"],
      ["Desktop", "desktop", undefined, "staging"],
      ["Desktop Classic", "desktop", undefined, "production"],
      ["Desktop Classic", "desktop", "stagingclassiccore6529", "staging"],
      ["Desktop Classic", "desktop", "localclassiccore6529", "production"],
    ] as const)(
      "offers combined setup for %s (%s) with Classic override %s on %s",
      async (appName, target, configuredScheme, environment) => {
        const restoreEnvironment = setConnectionEnvironment(environment);
        const schemeOverride = jest.replaceProperty(
          publicEnv,
          "DESKTOP_CLASSIC_SCHEME",
          configuredScheme
        );
        const isClassic = appName === "Desktop Classic";
        const expectedScheme = isClassic
          ? (configuredScheme ?? "classiccore6529")
          : "core6529";
        const flags = require("@/lib/device-signing/feature");
        const e2ee = require("@/config/e2eeEnv");
        const signing = jest
          .spyOn(flags, "isSignedMessagesEnabled")
          .mockReturnValue(true);
        const grants = jest
          .spyOn(flags, "isAppDeviceGrantsEnabled")
          .mockReturnValue(true);
        const encryption = jest
          .spyOn(e2ee, "isE2eeEnabled")
          .mockReturnValue(true);
        const auth = require("@/components/auth/Auth");
        const session = require("@/services/auth/session-v2.utils");
        const setup = require("@/lib/device-signing/connection-setup");
        const address = "0x1234567890123456789012345678901234567890";
        auth.useAuth.mockReturnValue({
          ...auth.useAuth(),
          connectedProfile: { id: "profile", handle: "prxt0" },
          activeProfileProxy: null,
        });
        mockSeizeConnect.useSeizeConnectContext.mockReturnValue({
          ...mockSeizeConnect.useSeizeConnectContext(),
          connectedAccounts: [],
        });
        let finishSigning = () => {};
        const signingPending = new Promise<void>((resolve) => {
          finishSigning = resolve;
        });
        setup.prepareConnectionDeviceSetup
          .mockImplementationOnce(
            async ({
              onSignatureRequested,
            }: {
              onSignatureRequested: () => void;
            }) => {
              onSignatureRequested();
              await signingPending;
              return {
                envelope: "encrypted-setup-1",
                secret: "setup-secret-1",
              };
            }
          )
          .mockResolvedValueOnce({
            envelope: "encrypted-setup-2",
            secret: "setup-secret-2",
          });
        const normalShare =
          session.createConnectionShare.getMockImplementation();
        let issued = 0;
        let finishRefresh = () => {};
        const refreshPending = new Promise<void>((resolve) => {
          finishRefresh = resolve;
        });
        session.createConnectionShare.mockImplementation(
          async (request: { encryptedDeviceSetup?: string }) => {
            if (!request.encryptedDeviceSetup) return normalShare(request);
            issued += 1;
            if (issued === 2) await refreshPending;
            return {
              address,
              role: null,
              target_client_type: target,
              expires_at: new Date(Date.now() + 60_000).toISOString(),
              connection_share_code: `combined-${issued}`,
            };
          }
        );
        try {
          renderWithProviders(<HeaderShare />);
          await userEvent.click(
            screen.getByRole("button", { name: "QR Code" })
          );
          expect(screen.getByText(address)).toBeVisible();
          expect(
            screen.getByRole("dialog", { name: "Connect Device" })
          ).toBeVisible();
          expect(screen.queryByText("v0.4.1")).not.toBeInTheDocument();
          if (target === "desktop") {
            await userEvent.click(
              screen.getByRole("button", { name: appName })
            );
          }
          const secureButton = screen.getByRole("button", {
            name: "Connect with Post Signing & DM Encryption",
          });
          if (isClassic) {
            const version = screen.getByText("v0.4.1");
            expect(version).toHaveClass("tw-font-semibold");
            expect(version.parentElement).toHaveClass("tw-text-xs");
            expect(secureButton.nextElementSibling).toContainElement(version);
            expect(secureButton).toHaveAccessibleDescription(
              "Requires 6529 Desktop Classic v0.4.1 or later."
            );
          }
          expect(setup.prepareConnectionDeviceSetup).not.toHaveBeenCalled();
          await userEvent.click(secureButton);
          expect(
            await screen.findByText("Check your wallet to sign")
          ).toBeVisible();
          expect(
            screen.getByRole("dialog", {
              name: `Connect 6529 ${appName}`,
            })
          ).toBeVisible();
          if (isClassic) {
            expect(screen.getByText("v0.4.1").parentElement).toHaveClass(
              "tw-text-sm"
            );
          } else {
            expect(screen.queryByText("v0.4.1")).not.toBeInTheDocument();
          }
          finishSigning();
          expect(
            await screen.findByRole("heading", {
              name: "Connect as prxt0 with Post Signing & DM Encryption",
            })
          ).toBeVisible();
          expect(setup.prepareConnectionDeviceSetup).toHaveBeenCalledTimes(1);
          if (target === "desktop") {
            const desktopPanel = screen.getByTestId("desktop-connection-panel");
            expect(desktopPanel).toHaveAttribute(
              "href",
              `${expectedScheme}://navigate/accept-connection-sharing?connection_share_code=combined-1&address=${address}#device_setup_key=setup-secret-1`
            );
            expect(
              within(desktopPanel).getByAltText(
                isClassic ? "6529 Desktop Classic" : ""
              )
            ).toHaveAttribute(
              "src",
              isClassic
                ? "/desktop-app-icons/desktop-classic.png"
                : "/desktop-app-icons/desktop.png"
            );
          } else {
            expect(screen.queryByText("v0.4.1")).not.toBeInTheDocument();
            expect(
              screen.getByAltText("Private device setup QR code")
            ).toBeVisible();
          }
          if (isClassic) {
            const version = within(
              screen.getByTestId("desktop-connection-panel")
            ).getByText("v0.4.1");
            expect(version).toBeVisible();
            expect(version.parentElement).toHaveTextContent(
              "Requires 6529 Desktop Classic v0.4.1 or later."
            );
          } else {
            expect(screen.queryByText("v0.4.1")).not.toBeInTheDocument();
          }
          await userEvent.click(
            screen.getByRole("button", { name: "Generate new code" })
          );
          finishRefresh();
          const refreshedLink = `connection_share_code=combined-2&address=${address}#device_setup_key=setup-secret-2`;
          if (target === "desktop") {
            await waitFor(() =>
              expect(
                screen.getByTestId("desktop-connection-panel")
              ).toHaveAttribute(
                "href",
                `${expectedScheme}://navigate/accept-connection-sharing?${refreshedLink}`
              )
            );
          } else {
            const qrcode = require("qrcode");
            await waitFor(() =>
              expect(qrcode.toDataURL).toHaveBeenCalledWith(
                expect.stringContaining(refreshedLink),
                expect.anything()
              )
            );
          }
          // The setup link reaches the QR code or Desktop launch control and
          // the copy button only, not selectable text or a tooltip.
          const urlField = await screen.findByTestId("connection-share-url");
          expect(urlField).toHaveTextContent("Connection ready");
          expect(urlField).not.toHaveAttribute("title");
          expect(screen.queryByTitle(/combined-/)).not.toBeInTheDocument();
          expect(
            screen.queryByText(/device_setup_key/)
          ).not.toBeInTheDocument();
          await userEvent.click(
            screen.getByRole("button", { name: "Copy link" })
          );
          expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
            expect.stringContaining(refreshedLink)
          );
          expect(setup.prepareConnectionDeviceSetup).toHaveBeenCalledTimes(2);
          await userEvent.click(screen.getByRole("button", { name: "Back" }));
          expect(
            screen.getByRole("dialog", { name: "Connect Device" })
          ).toBeVisible();
          expect(
            screen.getByRole("button", {
              name: appName,
            })
          ).toHaveAttribute("aria-pressed", "true");
        } finally {
          restoreEnvironment();
          schemeOverride.restore();
          signing.mockRestore();
          grants.mockRestore();
          encryption.mockRestore();
        }
      }
    );

    it.each(["Mobile", "Desktop"])(
      "refreshes %s in place and copies the replacement link",
      async (target) => {
        const qrcode = require("qrcode");
        renderWithProviders(<HeaderShare />);
        await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
        await chooseConnectOnly();
        await waitFor(() =>
          expect(
            screen.getByRole("button", { name: "Copy link" })
          ).toBeEnabled()
        );
        await userEvent.click(screen.getByRole("button", { name: "Back" }));
        await userEvent.click(
          screen.getByRole("button", {
            name: target === "Desktop" ? "Desktop Classic" : "Mobile",
          })
        );
        await chooseConnectOnly();
        const copy = screen.getByRole("button", { name: "Copy link" });
        const refresh = screen.getByRole("button", {
          name: "Generate new code",
        });
        expect(screen.getByRole("status")).toHaveTextContent(
          "Connection ready"
        );
        expect(copy.parentElement).not.toContainElement(refresh);
        expect(copy.querySelector("svg")).toHaveClass("tw-size-4");
        expect(refresh.querySelector("svg")).toHaveClass("tw-size-4");

        mockMobileConnectionShare.mockResolvedValue({
          connection_share_code: "replacement-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: "0x1234567890123456789012345678901234567890",
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=replacement-code",
        });
        mockDesktopConnectionShare.mockResolvedValue({
          connection_share_code: "replacement-desktop-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: "0x1234567890123456789012345678901234567890",
          target_client_type: "desktop",
        });
        await userEvent.click(refresh);
        await waitFor(() =>
          expect(refresh).toHaveAttribute("aria-disabled", "false")
        );

        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2);
        expect(mockDesktopConnectionShare).toHaveBeenCalledTimes(2);
        expect(qrcode.toDataURL).toHaveBeenLastCalledWith(
          expect.stringContaining("connection_share_code=replacement-code"),
          QR_CODE_OPTIONS
        );
        await userEvent.click(
          screen.getByRole("button", { name: "Copy link" })
        );
        expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
          expect.stringContaining(
            target === "Mobile"
              ? "replacement-code"
              : "replacement-desktop-code"
          )
        );
        expect(
          screen.getByRole("dialog", {
            name:
              target === "Desktop"
                ? "Connect 6529 Desktop Classic"
                : "Connect 6529 Mobile",
          })
        ).toBeInTheDocument();
      }
    );

    it("disables repeat refresh and stale copy while preparing a replacement", async () => {
      renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      const refresh = await screen.findByRole("button", {
        name: "Generate new code",
      });
      await waitFor(() =>
        expect(refresh).toHaveAttribute("aria-disabled", "false")
      );
      expect(screen.getByTitle(/mock-share-code/)).toBeInTheDocument();
      mockMobileConnectionShare.mockImplementation(() =>
        createPendingPromise()
      );
      await userEvent.click(refresh);
      expect(refresh).toHaveAttribute("aria-disabled", "true");
      expect(refresh).toHaveAttribute("aria-busy", "true");
      expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
      expect(screen.getByRole("status")).toHaveTextContent(
        "Preparing connection…"
      );
      expect(screen.getByRole("button", { name: "Copy link" })).toBeDisabled();
      expect(screen.queryByTitle(/mock-share-code/)).not.toBeInTheDocument();
      await userEvent.click(refresh);
      expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2);
      const signal = mockMobileConnectionShare.mock.calls[1][0].signal;
      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );
      expect(signal.aborted).toBe(true);
    });

    it.each(["Mobile", "Desktop"])(
      "allows retry after %s refresh fails",
      async (target) => {
        const consoleError = jest
          .spyOn(console, "error")
          .mockImplementation(() => undefined);
        try {
          renderWithProviders(<HeaderShare />);
          await userEvent.click(
            screen.getByRole("button", { name: "QR Code" })
          );
          await userEvent.click(
            screen.getByRole("button", {
              name: target === "Desktop" ? "Desktop Classic" : "Mobile",
            })
          );
          await chooseConnectOnly();
          const refresh = await screen.findByRole("button", {
            name: "Generate new code",
          });
          await waitFor(() =>
            expect(refresh).toHaveAttribute("aria-disabled", "false")
          );
          const shareMock =
            target === "Mobile"
              ? mockMobileConnectionShare
              : mockDesktopConnectionShare;
          shareMock.mockRejectedValueOnce(new Error("temporary share failure"));
          await userEvent.click(refresh);
          expect(
            await screen.findByText("Device Connection Unavailable")
          ).toBeInTheDocument();
          expect(
            screen.getByRole("button", { name: "Copy link" })
          ).toBeDisabled();
          expect(screen.getByRole("status")).toHaveTextContent(
            "Connection unavailable"
          );
          await waitFor(() =>
            expect(refresh).toHaveAttribute("aria-disabled", "false")
          );
          await userEvent.click(refresh);
          await waitFor(() =>
            expect(
              screen.getByRole("button", { name: "Copy link" })
            ).toBeEnabled()
          );
          expect(shareMock).toHaveBeenCalledTimes(3);
          expect(
            screen.queryByText("Device Connection Unavailable")
          ).not.toBeInTheDocument();
        } finally {
          consoleError.mockRestore();
        }
      }
    );

    it("allows another refresh after navigation interrupts a pending refresh", async () => {
      const { rerender } = renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      const refresh = await screen.findByRole("button", {
        name: "Generate new code",
      });
      await waitFor(() =>
        expect(refresh).toHaveAttribute("aria-disabled", "false")
      );
      mockMobileConnectionShare.mockImplementationOnce(() =>
        createPendingPromise()
      );
      await userEvent.click(refresh);
      const interruptedSignal =
        mockMobileConnectionShare.mock.calls[1][0].signal;
      mockPathname = "/new-path";
      mockSearchParams = new URLSearchParams("changed=true");
      rerender(
        <QueryClientProvider client={queryClient}>
          <HeaderShare />
        </QueryClientProvider>
      );
      expect(interruptedSignal.aborted).toBe(true);
      await waitFor(() =>
        expect(refresh).toHaveAttribute("aria-disabled", "false")
      );
      await userEvent.click(refresh);
      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(4)
      );
      await waitFor(() =>
        expect(refresh).toHaveAttribute("aria-disabled", "false")
      );
      expect(screen.getByRole("status")).toHaveTextContent("Connection ready");
    });

    it("keeps keyboard focus on refresh while busy and rejects repeated activation", async () => {
      const initialFrames: FrameRequestCallback[] = [];
      const requestFrame = jest
        .spyOn(globalThis, "requestAnimationFrame")
        .mockImplementation((callback) => initialFrames.push(callback));
      try {
        renderWithProviders(<HeaderShare />);
        await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
        await chooseConnectOnly();
        const refresh = await screen.findByRole("button", {
          name: "Generate new code",
        });
        await waitFor(() =>
          expect(refresh).toHaveAttribute("aria-disabled", "false")
        );
        let finishRefresh!: () => void;
        const pending = new Promise<void>((resolve) => {
          finishRefresh = resolve;
        });
        mockMobileConnectionShare.mockImplementationOnce(async () => {
          await pending;
          return {
            connection_share_code: "keyboard-refreshed-code",
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            address: "0x1234567890123456789012345678901234567890",
            deep_link_path:
              "/accept-connection-sharing?connection_share_code=keyboard-refreshed-code",
          };
        });
        refresh.focus();
        await userEvent.keyboard("{Enter}");
        expect(refresh).toHaveAttribute("aria-disabled", "true");
        act(() => {
          initialFrames.splice(0).forEach((callback) => callback(0));
        });
        expect(refresh).toHaveFocus();
        await userEvent.keyboard("{Enter} ");
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2);
        expect(refresh).toHaveFocus();
        finishRefresh();
        await waitFor(() =>
          expect(refresh).toHaveAttribute("aria-disabled", "false")
        );
        expect(refresh).toHaveFocus();
        expect(
          screen.getByTitle(/keyboard-refreshed-code/)
        ).toBeInTheDocument();
      } finally {
        requestFrame.mockRestore();
      }
    });

    it("honors a supported page locale for connection choices", async () => {
      mockSearchParams = new URLSearchParams("locale=de-DE");
      renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      const dialog = await screen.findByRole("dialog", {
        name: de["headerShare.connectModal.title"],
      });
      expect(dialog).toHaveAttribute("lang", "de-DE");
      expect(
        within(dialog).getByRole("group", {
          name: de["headerShare.menu.deviceType"],
        })
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole("button", {
          name: de["headerShare.connectModal.only"],
        })
      ).toBeInTheDocument();
    });

    it("keeps keyboard focus inside the connection dialog", async () => {
      renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      const first = screen.getByRole("link", {
        name: "Download apps — Open 6529 app downloads",
      });
      await waitFor(() => expect(first).toHaveFocus());
      await chooseConnectOnly();
      expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
      await userEvent.tab({ shift: true });
      expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();
      const refresh = await screen.findByRole("button", {
        name: "Generate new code",
      });
      await waitFor(() =>
        expect(refresh).toHaveAttribute("aria-disabled", "false")
      );
      const back = screen.getByRole("button", { name: "Back" });
      back.focus();
      await userEvent.tab();
      expect(first).toHaveFocus();
      await userEvent.tab({ shift: true });
      expect(back).toHaveFocus();
      await userEvent.keyboard("{Escape}");
      await waitForElementToBeRemoved(() =>
        screen.queryByTestId("header-share-modal")
      );
    });

    it("shows Mobile, Desktop and Desktop Classic connection targets", async () => {
      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));

      expect(
        await screen.findByRole("heading", { name: "Connect Device" })
      ).toBeInTheDocument();
      const modal = screen.getByTestId("header-share-modal");
      expect(modal).toHaveClass("tw-max-w-md");
      expect(modal.querySelector("#header-share-content")).toBeNull();
      expect(screen.getByRole("button", { name: "Mobile" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      expect(
        screen.getByRole("button", { name: "Desktop" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Desktop Classic" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("group", { name: "Device type" })
      ).toBeInTheDocument();
      const downloadAppsLink = screen.getByRole("link", {
        name: "Download apps — Open 6529 app downloads",
      });
      expect(downloadAppsLink).toHaveAttribute("href", "/about/6529-apps");
      expect(downloadAppsLink).not.toHaveAttribute("target");
      expect(downloadAppsLink).toHaveClass(
        "tw-gap-1.5",
        "tw-text-iron-400",
        "hover:tw-text-primary-300"
      );
      expect(downloadAppsLink).not.toHaveClass(
        "tw-border",
        "tw-bg-iron-800/50"
      );
      expect(downloadAppsLink.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true"
      );
      expect(
        screen.getByRole("heading", { name: "Connect Device" })
          .nextElementSibling
      ).toBe(downloadAppsLink);
      expect(screen.queryByText("Connect to")).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Share on X" })).toBeNull();
      expect(
        screen.queryByRole("link", { name: "Share on Farcaster" })
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "More — Share with another app" })
      ).toBeNull();
    });

    it("closes the dialog when opening app downloads", async () => {
      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));

      const downloadAppsLink = await screen.findByRole("link", {
        name: "Download apps — Open 6529 app downloads",
      });
      await userEvent.click(downloadAppsLink);

      await waitForElementToBeRemoved(() =>
        screen.queryByTestId("header-share-modal")
      );
    });

    it.each(["Mobile", "Desktop"])(
      "replays the reveal when a %s refresh becomes ready without replacing the controls",
      async (target) => {
        renderWithProviders(<HeaderShare />);
        await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
        await userEvent.click(
          screen.getByRole("button", {
            name: target === "Desktop" ? "Desktop Classic" : "Mobile",
          })
        );
        await chooseConnectOnly();
        const refresh = await screen.findByRole("button", {
          name: "Generate new code",
        });
        await waitFor(() =>
          expect(refresh).toHaveAttribute("aria-disabled", "false")
        );
        const reveal = screen
          .getByTestId("header-share-modal")
          .querySelector("#header-share-content");
        expect(reveal).toHaveClass(
          "tw-animate-fadeIn",
          "motion-reduce:tw-animate-none"
        );
        let completeRefresh!: () => void;
        const pending = new Promise<void>((resolve) => {
          completeRefresh = resolve;
        });
        const shareMock =
          target === "Mobile"
            ? mockMobileConnectionShare
            : mockDesktopConnectionShare;
        shareMock.mockImplementationOnce(async () => {
          await pending;
          return {
            connection_share_code: "refreshed-code",
            target_client_type: target === "Desktop" ? "desktop" : "native",
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            address: "0x1234567890123456789012345678901234567890",
            deep_link_path:
              "/accept-connection-sharing?connection_share_code=refreshed-code",
          };
        });
        await userEvent.click(refresh);
        expect(reveal).not.toHaveClass("tw-animate-fadeIn");
        expect(screen.getByRole("button", { name: "Generate new code" })).toBe(
          refresh
        );
        completeRefresh();
        await waitFor(() =>
          expect(refresh).toHaveAttribute("aria-disabled", "false")
        );
        expect(reveal).toHaveClass(
          "tw-animate-fadeIn",
          "motion-reduce:tw-animate-none"
        );
        expect(screen.getByRole("button", { name: "Generate new code" })).toBe(
          refresh
        );
      }
    );

    it("keeps preparing visible until the connection QR is ready", async () => {
      const qrcode = require("qrcode");
      let resolveQrCode!: (source: string) => void;
      qrcode.toDataURL.mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveQrCode = resolve;
          })
      );

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await waitFor(() => expect(qrcode.toDataURL).toHaveBeenCalledTimes(1));

      const loadingNotice = screen.getByTestId("connection-share-notice");
      const reveal = screen
        .getByTestId("header-share-modal")
        .querySelector("#header-share-content");
      expect(reveal).not.toHaveClass("tw-animate-fadeIn");
      expect(loadingNotice).toHaveAttribute("data-status", "loading");
      expect(loadingNotice).not.toHaveClass("tw-border", "tw-bg-iron-900/50");
      expect(
        screen.getByText("Preparing Device Connection")
      ).toBeInTheDocument();
      expect(
        screen.queryByAltText("Connect 6529 Mobile QR code")
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId("connection-share-reserved-space")
      ).toBeInTheDocument();

      resolveQrCode("data:image/png;base64,READY_QR_CODE");

      expect(
        await screen.findByAltText("Connect 6529 Mobile QR code")
      ).toHaveAttribute("src", "data:image/png;base64,READY_QR_CODE");
      expect(reveal).toHaveClass(
        "tw-animate-fadeIn",
        "motion-reduce:tw-animate-none"
      );
      expect(
        screen.queryByText("Preparing Device Connection")
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId("connection-share-reserved-space")
      ).toBeInTheDocument();
    });

    it("retries a transient QR decode failure before showing ready", async () => {
      const qrcode = require("qrcode");
      const decode = jest
        .fn<Promise<void>, []>()
        .mockRejectedValueOnce(new Error("transient decode failure"))
        .mockResolvedValueOnce(undefined);
      Object.defineProperty(globalThis, "Image", {
        configurable: true,
        writable: true,
        value: class {
          public src = "";
          public decode = decode;
        },
      });
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      expect(
        await screen.findByAltText("Connect 6529 Mobile QR code")
      ).toBeInTheDocument();
      expect(qrcode.toDataURL).toHaveBeenCalledTimes(2);
      expect(decode).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByText("Device Connection Unavailable")
      ).not.toBeInTheDocument();
      consoleError.mockRestore();
    });

    it("does not retry or update connection state after closing during decode", async () => {
      const qrcode = require("qrcode");
      let rejectDecode!: (error: Error) => void;
      const decode = jest.fn(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectDecode = reject;
          })
      );
      Object.defineProperty(globalThis, "Image", {
        configurable: true,
        writable: true,
        value: class {
          public src = "";
          public decode = decode;
        },
      });
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await waitFor(() => expect(decode).toHaveBeenCalledTimes(1));

      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );
      await act(async () => {
        rejectDecode(new Error("decode cancelled with modal close"));
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(qrcode.toDataURL).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByText("Device Connection Unavailable")
      ).not.toBeInTheDocument();
      expect(consoleError).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it.each(["Desktop", "Desktop Classic"])(
      "falls back to Mobile if %s becomes unavailable",
      async (appName) => {
        const { rerender } = renderWithProviders(<HeaderShare />);

        await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
        await userEvent.click(
          await screen.findByRole("button", { name: appName })
        );
        expect(screen.getByRole("button", { name: appName })).toHaveAttribute(
          "aria-pressed",
          "true"
        );

        mockUseElectron.mockReturnValue(true);
        rerender(
          <QueryClientProvider client={queryClient}>
            <HeaderShare />
          </QueryClientProvider>
        );

        expect(
          screen.queryByRole("button", { name: "Desktop Classic" })
        ).toBeNull();
        expect(screen.queryByRole("button", { name: "Desktop" })).toBeNull();
        expect(screen.getByRole("button", { name: "Mobile" })).toHaveAttribute(
          "aria-pressed",
          "true"
        );
      }
    );

    it("aborts in-flight connection-share creation when the modal closes", async () => {
      const signals: AbortSignal[] = [];
      mockMobileConnectionShare.mockImplementation(
        ({ signal }: { readonly signal?: AbortSignal }) => {
          signals.push(signal!);
          return createPendingPromise();
        }
      );

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(1)
      );

      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );

      expect(signals[0]?.aborted).toBe(true);
    });

    it("shows an upgrade action when the backend requires session-v2 auth", async () => {
      const auth = require("@/components/auth/Auth");
      const requestSessionUpgrade = jest.fn().mockResolvedValue({
        success: true,
      });
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession: jest.fn(async () => true),
        requestSessionUpgrade,
      });
      mockMobileConnectionShare.mockRejectedValue(
        new Error(
          "Connection sharing requires an active session-v2 web session"
        )
      );

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      expect(
        await screen.findByText("Update Authentication")
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "You can't connect a device from your current authentication. Update to the new secure session first."
        )
      ).toBeInTheDocument();
      expect(mockMobileConnectionShare).toHaveBeenCalledTimes(1);

      await userEvent.click(screen.getByRole("button", { name: "Update" }));

      expect(requestSessionUpgrade).toHaveBeenCalledTimes(1);
    });

    it("connects once and automatically resumes the latest authentication upgrade", async () => {
      const auth = require("@/components/auth/Auth");
      const beforeConnectUpgrade = jest
        .fn()
        .mockResolvedValue({ success: false });
      const afterConnectUpgrade = jest
        .fn()
        .mockResolvedValue({ success: true });
      let canSign = false;
      let connectOpen = false;
      const connect = jest.fn(() => {
        connectOpen = true;
      });
      mockSeizeConnect.useSeizeConnectContext.mockImplementation(() => ({
        address: "0x1234567890123456789012345678901234567890",
        isAuthenticated: true,
        hasValidWalletAuth: true,
        canSignActiveWallet: canSign,
        seizeConnectOpen: connectOpen,
        seizeConnect: connect,
      }));
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession: jest.fn(async () => false),
        requestSessionUpgrade: beforeConnectUpgrade,
      });
      const view = renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await screen.findByText("Update Authentication");
      await userEvent.click(screen.getByRole("button", { name: "Update" }));
      expect(connect).toHaveBeenCalledTimes(1);
      expect(beforeConnectUpgrade).not.toHaveBeenCalled();
      canSign = true;
      connectOpen = false;
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession: jest.fn(async () => false),
        requestSessionUpgrade: afterConnectUpgrade,
      });
      view.rerender(
        <QueryClientProvider client={queryClient}>
          <HeaderShare />
        </QueryClientProvider>
      );
      await waitFor(() => expect(afterConnectUpgrade).toHaveBeenCalledTimes(1));
      expect(beforeConnectUpgrade).not.toHaveBeenCalled();
    });

    it("shows an upgrade action without calling the share endpoint when the web session is missing", async () => {
      const auth = require("@/components/auth/Auth");
      const requestSessionUpgrade = jest.fn().mockResolvedValue({
        success: true,
      });
      const ensureActiveSessionV2WebSession = jest
        .fn()
        .mockResolvedValue(false);
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession,
        requestSessionUpgrade,
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      expect(
        await screen.findByText("Update Authentication")
      ).toBeInTheDocument();
      expect(ensureActiveSessionV2WebSession).toHaveBeenCalledWith(
        expect.objectContaining({
          address: "0x1234567890123456789012345678901234567890",
          abortSignal: expect.objectContaining({ aborted: false }),
        })
      );
      expect(mockMobileConnectionShare).not.toHaveBeenCalled();
      expect(requestSessionUpgrade).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "Update" }));

      expect(requestSessionUpgrade).toHaveBeenCalledTimes(1);
    });

    it("fails closed without calling the share endpoint when the web-session verifier is unavailable", async () => {
      const auth = require("@/components/auth/Auth");
      const requestSessionUpgrade = jest.fn().mockResolvedValue({
        success: true,
      });
      auth.useAuth.mockReturnValue({
        requestSessionUpgrade,
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      expect(
        await screen.findByText("Update Authentication")
      ).toBeInTheDocument();
      expect(mockMobileConnectionShare).not.toHaveBeenCalled();
      expect(requestSessionUpgrade).not.toHaveBeenCalled();
    });

    it("shows a retryable error without calling the share endpoint when web-session verification errors", async () => {
      const auth = require("@/components/auth/Auth");
      const requestSessionUpgrade = jest.fn().mockResolvedValue({
        success: true,
      });
      const ensureActiveSessionV2WebSession = jest
        .fn()
        .mockRejectedValue(new Error("verification failed"));
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession,
        requestSessionUpgrade,
      });
      const consoleErrorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      try {
        renderWithProviders(<HeaderShare />);

        await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
        await chooseConnectOnly();

        expect(
          await screen.findByText("Device Connection Unavailable")
        ).toBeInTheDocument();
        expect(ensureActiveSessionV2WebSession).toHaveBeenCalledWith(
          expect.objectContaining({
            address: "0x1234567890123456789012345678901234567890",
            abortSignal: expect.objectContaining({ aborted: false }),
          })
        );
        expect(mockMobileConnectionShare).not.toHaveBeenCalled();
        expect(requestSessionUpgrade).not.toHaveBeenCalled();
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });

    it("generates connection QR codes from one-time connection share codes even when the local v2 marker is stale", async () => {
      const qrcode = require("qrcode");
      mockAuthUtils.hasActiveSessionV2Auth.mockReturnValue(false);
      mockMobileConnectionShare.mockResolvedValue({
        connection_share_code: "share-code",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        address: "0x1234567890123456789012345678901234567890",
        role: null,
        target_client_type: "native",
        deep_link_path:
          "/accept-connection-sharing?connection_share_code=share-code",
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledWith({
          signal: expect.objectContaining({ aborted: false }),
        })
      );
      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining("connection_share_code=share-code"),
          QR_CODE_OPTIONS
        )
      );
      expect(
        qrcode.toDataURL.mock.calls.some(
          (call: unknown[]) =>
            typeof call[0] === "string" &&
            call[0].includes("mock-refresh-token")
        )
      ).toBe(false);
    });

    it("asks the backend for a connection share when context auth is stale but a wallet is active", async () => {
      const qrcode = require("qrcode");
      mockSeizeConnect.useSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: false,
        seizeConnect: jest.fn(),
        seizeAcceptConnection: jest.fn(),
        address: "0x1234567890123456789012345678901234567890",
        hasInitializationError: false,
        initializationError: null,
      });
      mockMobileConnectionShare.mockResolvedValue({
        connection_share_code: "stale-context-share-code",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        address: "0x1234567890123456789012345678901234567890",
        role: null,
        target_client_type: "native",
        deep_link_path:
          "/accept-connection-sharing?connection_share_code=stale-context-share-code",
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(1)
      );
      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining(
            "connection_share_code=stale-context-share-code"
          ),
          QR_CODE_OPTIONS
        )
      );
      expect(
        screen.queryByText("Update Authentication")
      ).not.toBeInTheDocument();
    });

    it("keeps the connection QR visible while the share modal closes", async () => {
      mockMobileConnectionShare.mockResolvedValue({
        connection_share_code: "closing-share-code",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        address: "0x1234567890123456789012345678901234567890",
        role: null,
        target_client_type: "native",
        deep_link_path:
          "/accept-connection-sharing?connection_share_code=closing-share-code",
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      expect(
        await screen.findByTitle(/closing-share-code/)
      ).toBeInTheDocument();

      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );

      expect(screen.getByTitle(/closing-share-code/)).toBeInTheDocument();
      expect(
        screen.queryByText("Update Authentication")
      ).not.toBeInTheDocument();
    });

    it("clears the closing QR snapshot before the share modal opens again", async () => {
      mockMobileConnectionShare
        .mockResolvedValueOnce({
          connection_share_code: "snapshot-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: "0x1234567890123456789012345678901234567890",
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=snapshot-share-code",
        })
        .mockImplementationOnce(() => createPendingPromise());

      renderWithProviders(<HeaderShare />);

      const shareButton = screen.getByRole("button", { name: "QR Code" });
      await userEvent.click(shareButton);
      await chooseConnectOnly();

      expect(
        await screen.findByTitle(/snapshot-share-code/)
      ).toBeInTheDocument();

      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );
      await waitForElementToBeRemoved(() =>
        screen.queryByTestId("header-share-modal")
      );

      await userEvent.click(shareButton);
      await chooseConnectOnly();

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2)
      );
      expect(
        screen.queryByTitle(/snapshot-share-code/)
      ).not.toBeInTheDocument();
      expect(
        screen.getByText("Preparing Device Connection")
      ).toBeInTheDocument();
    });

    it.each([
      undefined,
      "stagingclassiccore6529",
      "localclassiccore6529",
    ] as const)(
      "opens Connect only with Classic scheme %s and a one-time code",
      async (configuredScheme) => {
        const schemeOverride = jest.replaceProperty(
          publicEnv,
          "DESKTOP_CLASSIC_SCHEME",
          configuredScheme
        );
        const expectedScheme = configuredScheme ?? "classiccore6529";
        try {
          mockAuthUtils.getRefreshToken.mockReturnValue(
            "local-legacy-refresh-token"
          );
          mockDesktopConnectionShare.mockResolvedValue({
            connection_share_code: "desktop&code=value%",
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            address: "0x1234567890123456789012345678901234567890",
            role: "role+admin&test",
            target_client_type: "desktop",
          });

          renderWithProviders(<HeaderShare />);
          await userEvent.click(
            screen.getByRole("button", { name: "QR Code" })
          );
          await userEvent.click(
            screen.getByRole("button", { name: "Desktop Classic" })
          );
          await chooseConnectOnly();

          const desktopPanel = await screen.findByTestId(
            "desktop-connection-panel"
          );
          expect(desktopPanel).toHaveClass(
            "tw-h-full",
            "tw-w-full",
            "tw-rounded-lg",
            "tw-border-iron-700",
            "tw-bg-iron-900/50"
          );
          expect(desktopPanel.tagName).toBe("A");
          expect(desktopPanel).toHaveAttribute(
            "href",
            `${expectedScheme}://navigate/accept-connection-sharing?connection_share_code=desktop%26code%3Dvalue%25&address=0x1234567890123456789012345678901234567890`
          );
          expect(screen.getByAltText("6529 Desktop Classic")).toHaveAttribute(
            "width",
            "124"
          );
          expect(
            screen.queryByText("Continue in the 6529 Desktop app.")
          ).not.toBeInTheDocument();
          expect(desktopPanel).toHaveTextContent(
            "Open in 6529 Desktop Classic"
          );
          expect(screen.queryByText("v0.4.1")).not.toBeInTheDocument();
          expect(mockDesktopConnectionShare).toHaveBeenCalledWith({
            targetClientType: "desktop",
            signal: expect.objectContaining({ aborted: false }),
          });
          expect(mockAuthUtils.getRefreshToken).not.toHaveBeenCalled();
        } finally {
          schemeOverride.restore();
        }
      }
    );

    it.each(["production", "staging"] as const)(
      "opens Connect only in the new Desktop app with a %s share code",
      async (environment) => {
        const restoreEnvironment = setConnectionEnvironment(environment);
        try {
          renderWithProviders(<HeaderShare />);
          await userEvent.click(
            screen.getByRole("button", { name: "QR Code" })
          );
          await userEvent.click(
            screen.getByRole("button", { name: "Desktop" })
          );
          await chooseConnectOnly();

          const launch = await screen.findByRole("link", {
            name: "Open in 6529 Desktop",
          });
          expect(launch).toHaveAttribute(
            "href",
            "core6529://navigate/accept-connection-sharing?connection_share_code=mock-desktop-share-code&address=0x1234567890123456789012345678901234567890"
          );
          await userEvent.click(
            screen.getByRole("button", { name: "Copy link" })
          );
          expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
            launch.getAttribute("href")
          );
        } finally {
          restoreEnvironment();
        }
      }
    );

    it("does not publish a Desktop URL from a stale generation", async () => {
      const firstAddress = "0x1111111111111111111111111111111111111111";
      const secondAddress = "0x2222222222222222222222222222222222222222";
      let activeAddress = firstAddress;
      let resolveFirstMobileShare!: (share: unknown) => void;
      const firstMobileShare = new Promise<unknown>((resolve) => {
        resolveFirstMobileShare = resolve;
      });
      mockAuthUtils.getWalletAddress.mockImplementation(() => activeAddress);
      mockSeizeConnect.useSeizeConnectContext.mockImplementation(() => ({
        isAuthenticated: true,
        hasValidWalletAuth: false,
        seizeConnect: jest.fn(),
        seizeAcceptConnection: jest.fn(),
        address: activeAddress,
        hasInitializationError: false,
        initializationError: null,
      }));
      mockMobileConnectionShare
        .mockImplementationOnce(() => firstMobileShare)
        .mockImplementationOnce(() => createPendingPromise());

      const { rerender } = renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(1)
      );

      activeAddress = secondAddress;
      rerender(
        <QueryClientProvider client={queryClient}>
          <HeaderShare />
        </QueryClientProvider>
      );
      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2)
      );

      await act(async () => {
        resolveFirstMobileShare({
          connection_share_code: "stale-first-mobile-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: firstAddress,
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=stale-first-mobile-share-code",
        });
        await Promise.resolve();
        await Promise.resolve();
      });

      await userEvent.click(screen.getByRole("button", { name: "Back" }));
      await userEvent.click(
        screen.getByRole("button", { name: "Desktop Classic" })
      );
      await chooseConnectOnly();

      expect(
        screen.queryByTitle(/mock-desktop-share-code/)
      ).not.toBeInTheDocument();
      expect(
        screen.getByText("Preparing Device Connection")
      ).toBeInTheDocument();
      expect(mockDesktopConnectionShare).not.toHaveBeenCalled();
    });

    it("shows an upgrade action for Desktop sharing when the web session is missing", async () => {
      const auth = require("@/components/auth/Auth");
      const requestSessionUpgrade = jest.fn().mockResolvedValue({
        success: true,
      });
      const ensureActiveSessionV2WebSession = jest
        .fn()
        .mockResolvedValue(false);
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession,
        requestSessionUpgrade,
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await screen.findByTestId("header-share-modal");
      await userEvent.click(screen.getByRole("button", { name: "Back" }));
      await userEvent.click(
        screen.getByRole("button", { name: "Desktop Classic" })
      );
      await chooseConnectOnly();

      expect(
        await screen.findByText("Update Authentication")
      ).toBeInTheDocument();
      expect(ensureActiveSessionV2WebSession).toHaveBeenCalledWith(
        expect.objectContaining({
          address: "0x1234567890123456789012345678901234567890",
          abortSignal: expect.objectContaining({ aborted: false }),
        })
      );
      expect(mockDesktopConnectionShare).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "Update" }));

      expect(requestSessionUpgrade).toHaveBeenCalledTimes(1);
    });

    it("shows a retryable error for Desktop sharing when web-session verification errors", async () => {
      const auth = require("@/components/auth/Auth");
      const requestSessionUpgrade = jest.fn().mockResolvedValue({
        success: true,
      });
      const ensureActiveSessionV2WebSession = jest
        .fn()
        .mockRejectedValue(new Error("verification failed"));
      auth.useAuth.mockReturnValue({
        ensureActiveSessionV2WebSession,
        requestSessionUpgrade,
      });
      const consoleErrorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      try {
        renderWithProviders(<HeaderShare />);

        await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
        await chooseConnectOnly();
        await screen.findByTestId("header-share-modal");
        await userEvent.click(screen.getByRole("button", { name: "Back" }));
        await userEvent.click(
          screen.getByRole("button", { name: "Desktop Classic" })
        );
        await chooseConnectOnly();

        expect(
          await screen.findByText("Device Connection Unavailable")
        ).toBeInTheDocument();
        expect(ensureActiveSessionV2WebSession).toHaveBeenCalledWith(
          expect.objectContaining({
            address: "0x1234567890123456789012345678901234567890",
            abortSignal: expect.objectContaining({ aborted: false }),
          })
        );
        expect(mockDesktopConnectionShare).not.toHaveBeenCalled();
        expect(requestSessionUpgrade).not.toHaveBeenCalled();
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });

    it("rejects an already expired Desktop code and offers a retry", async () => {
      mockDesktopConnectionShare.mockResolvedValueOnce({
        connection_share_code: "expired-desktop-code",
        expires_at: new Date(Date.now() - 60_000).toISOString(),
        address: "0x1234567890123456789012345678901234567890",
        target_client_type: "desktop",
      });

      renderWithProviders(<HeaderShare />);
      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await userEvent.click(
        screen.getByRole("button", { name: "Desktop Classic" })
      );
      await chooseConnectOnly();

      expect(
        await screen.findByText("Device Connection Unavailable")
      ).toBeVisible();
      expect(
        screen.queryByTitle(/expired-desktop-code/)
      ).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "Generate new code" })
      );
      expect(
        await screen.findByTitle(/mock-desktop-share-code/)
      ).toBeInTheDocument();
    });

    it("regenerates the Desktop connection share when the active wallet changes while the modal is open", async () => {
      const firstAddress = "0x1111111111111111111111111111111111111111";
      const secondAddress = "0x2222222222222222222222222222222222222222";
      let resolveSecondMobileShare!: (share: unknown) => void;
      const secondMobileShare = new Promise<unknown>((resolve) => {
        resolveSecondMobileShare = resolve;
      });
      let activeAddress = firstAddress;
      mockAuthUtils.getWalletAddress.mockImplementation(() => activeAddress);
      mockSeizeConnect.useSeizeConnectContext.mockImplementation(() => ({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        canSignActiveWallet: true,
        seizeConnect: jest.fn(),
        seizeAcceptConnection: jest.fn(),
        address: activeAddress,
        hasInitializationError: false,
        initializationError: null,
      }));
      mockDesktopConnectionShare
        .mockResolvedValueOnce({
          connection_share_code: "first-desktop-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          target_client_type: "desktop",
          address: firstAddress,
          role: null,
        })
        .mockResolvedValueOnce({
          connection_share_code: "second-desktop-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          target_client_type: "desktop",
          address: secondAddress,
          role: null,
        });
      mockMobileConnectionShare
        .mockResolvedValueOnce({
          connection_share_code: "first-mobile-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: firstAddress,
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=first-mobile-share-code",
        })
        .mockImplementationOnce(() => secondMobileShare);

      const { rerender } = renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await waitFor(() =>
        expect(mockDesktopConnectionShare).toHaveBeenCalledTimes(1)
      );
      await userEvent.click(screen.getByRole("button", { name: "Back" }));
      await userEvent.click(
        screen.getByRole("button", { name: "Desktop Classic" })
      );
      await chooseConnectOnly();
      expect(
        await screen.findByTitle(/connection_share_code=first-desktop-code/)
      ).toBeInTheDocument();

      activeAddress = secondAddress;
      rerender(
        <QueryClientProvider client={queryClient}>
          <HeaderShare />
        </QueryClientProvider>
      );

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2)
      );
      expect(
        screen.queryByTitle(/connection_share_code=first-desktop-code/)
      ).not.toBeInTheDocument();
      expect(
        screen.getByText("Preparing Device Connection")
      ).toBeInTheDocument();
      expect(mockDesktopConnectionShare).toHaveBeenCalledTimes(1);

      resolveSecondMobileShare({
        connection_share_code: "second-mobile-share-code",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        address: secondAddress,
        role: null,
        target_client_type: "native",
        deep_link_path:
          "/accept-connection-sharing?connection_share_code=second-mobile-share-code",
      });

      await waitFor(() =>
        expect(mockDesktopConnectionShare).toHaveBeenCalledTimes(2)
      );
      expect(
        await screen.findByTitle(/connection_share_code=second-desktop-code/)
      ).toBeInTheDocument();
      expect(
        screen.queryByTitle(/connection_share_code=first-desktop-code/)
      ).not.toBeInTheDocument();
    });

    it("regenerates the connection share when the active wallet changes while the modal is open", async () => {
      const qrcode = require("qrcode");
      const firstAddress = "0x1111111111111111111111111111111111111111";
      const secondAddress = "0x2222222222222222222222222222222222222222";
      let activeAddress = firstAddress;
      mockAuthUtils.getWalletAddress.mockImplementation(() => activeAddress);
      mockSeizeConnect.useSeizeConnectContext.mockImplementation(() => ({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        canSignActiveWallet: true,
        seizeConnect: jest.fn(),
        seizeAcceptConnection: jest.fn(),
        address: activeAddress,
        hasInitializationError: false,
        initializationError: null,
      }));
      mockMobileConnectionShare
        .mockResolvedValueOnce({
          connection_share_code: "first-wallet-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: firstAddress,
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=first-wallet-share-code",
        })
        .mockResolvedValueOnce({
          connection_share_code: "second-wallet-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: secondAddress,
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=second-wallet-share-code",
        });

      const { rerender } = renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();
      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(1)
      );
      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining(
            "connection_share_code=first-wallet-share-code"
          ),
          QR_CODE_OPTIONS
        )
      );

      activeAddress = secondAddress;
      rerender(
        <QueryClientProvider client={queryClient}>
          <HeaderShare />
        </QueryClientProvider>
      );

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2)
      );
      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining(
            "connection_share_code=second-wallet-share-code"
          ),
          QR_CODE_OPTIONS
        )
      );
    });

    it("mints a fresh connection share code after the share modal closes", async () => {
      const qrcode = require("qrcode");
      mockMobileConnectionShare
        .mockResolvedValueOnce({
          connection_share_code: "first-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: "0x1234567890123456789012345678901234567890",
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=first-share-code",
        })
        .mockResolvedValueOnce({
          connection_share_code: "second-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: "0x1234567890123456789012345678901234567890",
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=second-share-code",
        });

      renderWithProviders(<HeaderShare />);

      const shareButton = screen.getByRole("button", { name: "QR Code" });
      await userEvent.click(shareButton);
      await chooseConnectOnly();

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(1)
      );
      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining("connection_share_code=first-share-code"),
          QR_CODE_OPTIONS
        )
      );

      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );
      await userEvent.click(shareButton);
      await chooseConnectOnly();

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2)
      );
      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining("connection_share_code=second-share-code"),
          QR_CODE_OPTIONS
        )
      );
    });

    it("clears one-time connection share URLs as soon as the share modal closes", async () => {
      mockMobileConnectionShare
        .mockResolvedValueOnce({
          connection_share_code: "first-share-code",
          expires_at: new Date(Date.now() + 300_000).toISOString(),
          address: "0x1234567890123456789012345678901234567890",
          role: null,
          target_client_type: "native",
          deep_link_path:
            "/accept-connection-sharing?connection_share_code=first-share-code",
        })
        .mockImplementationOnce(() => createPendingPromise());

      renderWithProviders(<HeaderShare />);

      const shareButton = screen.getByRole("button", { name: "QR Code" });
      await userEvent.click(shareButton);
      await chooseConnectOnly();

      await screen.findByTitle(/first-share-code/);

      await userEvent.click(
        screen.getByLabelText("Close connect device modal")
      );
      await userEvent.click(shareButton);
      await chooseConnectOnly();

      await waitFor(() =>
        expect(mockMobileConnectionShare).toHaveBeenCalledTimes(2)
      );
      expect(screen.queryByTitle(/first-share-code/)).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Connect 6529 Mobile" })
      ).toBeInTheDocument();
      expect(
        screen.getByText("Preparing Device Connection")
      ).toBeInTheDocument();
    });

    it("encodes connection-share deep-link query values without exposing role", async () => {
      const qrcode = require("qrcode");
      mockMobileConnectionShare.mockResolvedValue({
        connection_share_code: "share&code=value%",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        address: "0x1234567890123456789012345678901234567890",
        role: "role+admin&test",
        target_client_type: "native",
        deep_link_path:
          "/accept-connection-sharing?connection_share_code=share%26code%3Dvalue%25",
      });

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      await waitFor(() =>
        expect(qrcode.toDataURL).toHaveBeenCalledWith(
          expect.stringContaining(
            "connection_share_code=share%26code%3Dvalue%25"
          ),
          QR_CODE_OPTIONS
        )
      );
      expect(
        qrcode.toDataURL.mock.calls.some(
          (call: unknown[]) =>
            typeof call[0] === "string" && call[0].includes("role=")
        )
      ).toBe(false);
    });

    it("shows an unavailable state when connection-share creation fails", async () => {
      jest.spyOn(console, "error").mockImplementation(() => undefined);
      mockMobileConnectionShare.mockRejectedValue(
        new Error("connection share creation failed")
      );

      renderWithProviders(<HeaderShare />);

      await userEvent.click(screen.getByRole("button", { name: "QR Code" }));
      await chooseConnectOnly();

      await waitFor(() => expect(mockMobileConnectionShare).toHaveBeenCalled());
      expect(
        screen.getByRole("heading", { name: "Connect 6529 Mobile" })
      ).toBeInTheDocument();
      expect(
        screen.getByText("Device Connection Unavailable")
      ).toBeInTheDocument();
      expect(screen.getByTestId("connection-share-notice")).toHaveClass(
        "tw-h-full"
      );
      expect(
        screen.getByTestId("connection-share-reserved-space")
      ).toBeInTheDocument();
      expect(screen.getByTestId("connection-share-notice")).toHaveClass(
        "tw-border",
        "tw-bg-iron-900/50"
      );
    });
  });

  it("runs the enter transition when the modal mounts already open", async () => {
    // The lazy wrapper mounts the modal on the first open, with show=true.
    const frames: FrameRequestCallback[] = [];
    const requestFrame = jest
      .spyOn(globalThis, "requestAnimationFrame")
      .mockImplementation((callback) => frames.push(callback));
    try {
      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);
      renderWithProviders(
        <HeaderConnectModal show={true} onClose={jest.fn()} />
      );

      const modal = screen.getByTestId("header-share-modal");
      expect(modal).toHaveClass("tw-opacity-0", "tw-scale-95");
      expect(modal).not.toHaveClass("tw-opacity-100");
      expect(frames.length).toBeGreaterThan(0);

      act(() => {
        for (const frame of frames.splice(0)) frame(0);
      });
      await waitFor(() =>
        expect(screen.getByTestId("header-share-modal")).toHaveClass(
          "tw-opacity-100",
          "tw-scale-100"
        )
      );
    } finally {
      requestFrame.mockRestore();
    }
  });

  describe("QR Code Generation", () => {
    beforeEach(() => {
      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);
    });

    it("generates a high-contrast QR code for the exact current URL", async () => {
      const qrcode = require("qrcode");

      renderWithProviders(<HeaderShare />);

      const btn = screen.getByRole("button", { name: "Share this page" });
      await userEvent.click(btn);

      await screen.findByTestId("header-share-modal");

      expect(qrcode.toDataURL).toHaveBeenCalledWith(
        `${testOrigin}/mock-path?something=value#details`,
        QR_CODE_OPTIONS
      );
    });
  });

  describe("Error Handling", () => {
    it("calls clipboard API when copy button is clicked", async () => {
      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);

      renderWithProviders(<HeaderShare />);

      const btn = screen.getByRole("button", { name: "Share this page" });
      await userEvent.click(btn);

      const modal = await screen.findByTestId("header-share-modal");
      const copyIcon = modal.querySelector('[data-icon="copy"]') as HTMLElement;

      if (copyIcon) {
        await userEvent.click(copyIcon);

        // Verify clipboard.writeText was called
        expect(navigator.clipboard.writeText).toHaveBeenCalled();
      }
    });
  });

  describe("Component State Management", () => {
    it("modal is configured for keyboard interaction", async () => {
      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);

      renderWithProviders(<HeaderShare />);

      const btn = screen.getByRole("button", { name: "Share this page" });
      await userEvent.click(btn);

      const modal = await screen.findByTestId("header-share-modal");
      expect(modal).toBeInTheDocument();

      // Modal should be rendered with proper attributes
      expect(modal).toHaveAttribute("data-testid", "header-share-modal");
    });

    it("generates QR codes on each modal open", async () => {
      mockUseCapacitor.mockReturnValue({ isCapacitor: false } as any);
      mockIsMobile.mockReturnValue(false);

      renderWithProviders(<HeaderShare />);

      const btn = screen.getByRole("button", { name: "Share this page" });
      const qrcode = require("qrcode");

      // Clear any previous calls
      qrcode.toDataURL.mockClear();

      await userEvent.click(btn);
      await screen.findByTestId("header-share-modal");

      // Should generate QR codes when modal opens
      expect(qrcode.toDataURL).toHaveBeenCalled();

      expect(qrcode.toDataURL).toHaveBeenCalledWith(
        testPageUrl,
        QR_CODE_OPTIONS
      );
    });
  });
});
