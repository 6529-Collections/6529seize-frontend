import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import HeaderUserMenuDropdown from "@/components/header/user/HeaderUserMenuDropdown";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import type { AuthContextType } from "@/components/auth/authTypes";
import type { SeizeConnectContextType } from "@/components/auth/seizeConnectTypes";
import WebSidebarUser from "@/components/layout/sidebar/WebSidebarUser";
import { useChainSwitcher } from "@/components/header/useChainSwitcher";
import { PROFILE_DOUBLE_ACTIVATE_DELAY_MS } from "@/components/header/profile-activation.constants";
import { ProfileConnectedStatus } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import * as identityMovePhase from "@/hooks/useIdentityMovePhase";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { mainnet } from "viem/chains";
import { ImageScale } from "@/helpers/image.helpers";
import {
  CDN_AVATAR_URL,
  getRequestedImageSrc,
  scaledAvatarPath,
} from "@/__tests__/utils/avatarSrc";
import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";

jest.mock(
  "@/hooks/artwork-documentation/useArtworkDocumentationAccess",
  () => ({
    useArtworkDocumentationAccess: () => ({ enabled: false }),
  })
);

jest.mock(
  "@/components/header/user/HeaderUserProxyDropdownItem",
  () =>
    ({ disabled }: { readonly disabled?: boolean }) => (
      <button data-testid="item" disabled={disabled}>
        Proxy profile
      </button>
    )
);
jest.mock(
  "@/components/header/user/connected/HeaderUserConnectedAccounts",
  () =>
    (props: {
      readonly accounts: SeizeConnectContextType["connectedAccounts"];
      readonly canAddAccount: boolean;
      readonly onAddAccount: () => void;
      readonly onSignOutAll: () => void;
      readonly onSelectAccount: (address: string) => void;
    }) => (
      <div data-testid="connected-accounts">
        {props.canAddAccount && (
          <button onClick={props.onAddAccount}>Add profile</button>
        )}
        {props.accounts?.length > 1 && (
          <button onClick={props.onSignOutAll}>Sign out all</button>
        )}
        <button
          onClick={() => {
            const nextAccount = props.accounts?.find(
              (account: { isActive: boolean }) => !account.isActive
            );
            if (nextAccount) {
              props.onSelectAccount(nextAccount.address);
            }
          }}
        >
          Switch
        </button>
      </div>
    )
);
jest.mock("@/components/auth/SeizeConnectContext");
jest.mock("@/components/header/useChainSwitcher", () => ({
  useChainSwitcher: jest.fn(),
}));
jest.mock("@/components/header/share/HeaderShare", () => ({
  HeaderConnectModal: ({ show }: { readonly show: boolean }) =>
    show ? <div role="dialog" aria-label="Connect Device modal" /> : null,
  preloadHeaderQRModal: jest.fn(),
}));
jest.mock("@/components/header/user/HeaderUserConnect", () => () => null);
jest.mock("@/components/user/utils/level/UserLevel", () => () => null);
jest.mock("@/components/auth/connection-state-indicator", () => ({
  getConnectionProfileIndicator: () => ({
    avatarClassName: "",
    overlayClassName: "",
    title: "Connected",
  }),
}));
jest.mock("@/components/ipfs/IPFSContext", () => ({
  resolveIpfsUrlSync: (value: string) => value,
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false }),
}));
jest.mock("@/hooks/isMobileDevice", () => ({
  __esModule: true,
  useIsMobileDeviceStatus: () => ({
    isMobileDevice: false,
    isDeviceDetectionResolved: true,
  }),
}));
jest.mock("@/components/layout/sidebar/useSidebarIdentity", () => ({
  useSidebarIdentity: () => ({ profile: null, isLoading: false }),
}));
jest.mock("react-use", () => ({ useClickAway: jest.fn() }));

const mockConnect = jest.mocked(useSeizeConnectContext);
const mockUseChainSwitcher = jest.mocked(useChainSwitcher);

const profileBase: ApiIdentity = {
  id: "profile-1",
  chain_id: null,
  handle: "alice",
  normalised_handle: "alice",
  pfp: null,
  cic: 0,
  rep: 0,
  level: 0,
  tdh: 0,
  tdh_rate: 0,
  xtdh: 0,
  xtdh_rate: 0,
  consolidation_key: "profile-1",
  display: "Alice",
  primary_wallet: "0xabc",
  banner1: null,
  banner2: null,
  classification: ApiProfileClassification.Pseudonym,
  sub_classification: null,
  wallets: [{ wallet: "0xabc", display: "Alice", tdh: 0 }],
  active_main_stage_submission_ids: [],
  winner_main_stage_drop_ids: [],
  artist_of_prevote_cards: [],
  profile_wave_id: null,
  is_wave_creator: false,
};

const profileMin: ApiProfileMin = {
  id: "profile-min-1",
  chain_id: null,
  handle: "proxy",
  pfp: null,
  banner1_color: null,
  banner2_color: null,
  cic: 0,
  rep: 0,
  tdh: 0,
  tdh_rate: 0,
  xtdh: 0,
  xtdh_rate: 0,
  level: 0,
  classification: ApiProfileClassification.Pseudonym,
  sub_classification: null,
  primary_address: "0xproxy",
  subscribed_actions: [],
  archived: false,
  active_main_stage_submission_ids: [],
  winner_main_stage_drop_ids: [],
  artist_of_prevote_cards: [],
  profile_wave_id: null,
  is_wave_creator: false,
};

const profileProxy: ApiProfileProxy = {
  id: "proxy-1",
  granted_to: profileMin,
  created_at: 0,
  created_by: profileMin,
  actions: [],
};

type ConnectedAccount = SeizeConnectContextType["connectedAccounts"][number];

function connectedAccount(
  address: string,
  isActive: boolean
): ConnectedAccount {
  return {
    address,
    role: null,
    profileId: null,
    profileHandle: null,
    isActive,
    isConnected: true,
  };
}

interface RenderOptions {
  readonly artworkDocumentationEnabled?: boolean;
  readonly address?: string | undefined;
  readonly isAuthenticated?: boolean | undefined;
  readonly isConnected?: boolean | undefined;
  readonly isCollapsed?: boolean | undefined;
  readonly connectedAccounts?: readonly ConnectedAccount[] | undefined;
  readonly canAddConnectedAccount?: boolean | undefined;
  readonly seizeAddConnectedAccount?: (() => void) | undefined;
  readonly seizeConnect?: (() => void) | undefined;
  readonly seizeConnectFresh?: (() => Promise<void>) | undefined;
  readonly seizeDisconnect?: (() => Promise<void>) | undefined;
  readonly seizeDisconnectAndLogout?: (() => Promise<void>) | undefined;
  readonly seizeDisconnectAndLogoutAll?: (() => Promise<void>) | undefined;
  readonly seizeSwitchConnectedAccount?:
    | ((address: string) => void)
    | undefined;
  readonly requestSessionUpgrade?:
    | (() => Promise<{ success: boolean }>)
    | undefined;
  readonly sessionUpgradeRequired?: boolean | undefined;
  readonly receivedProfileProxies?: ApiProfileProxy[] | undefined;
  readonly activeProfileProxy?: ApiProfileProxy | null | undefined;
  readonly chains?: readonly { readonly id: number; readonly name: string }[];
  readonly currentChainName?: string | undefined;
  readonly nextChainName?: string | undefined;
  readonly switchToNextChain?: (() => boolean) | undefined;
  readonly profile?: ApiIdentity | undefined;
  readonly onOpenConnect?: (() => void) | undefined;
}

function createConnectContext(
  overrides: Partial<SeizeConnectContextType> = {}
): SeizeConnectContextType {
  const address = overrides.address ?? "0xabc";
  return {
    address,
    walletName: undefined,
    walletIcon: undefined,
    isSafeWallet: false,
    seizeConnect: jest.fn(),
    seizeConnectFresh: jest.fn().mockResolvedValue(undefined),
    seizeDisconnect: jest.fn().mockResolvedValue(undefined),
    seizeDisconnectAndLogout: jest.fn().mockResolvedValue(undefined),
    seizeDisconnectAndLogoutAll: jest.fn().mockResolvedValue(undefined),
    seizeAcceptConnection: jest.fn(),
    seizeConnectOpen: false,
    isConnected: true,
    canSignActiveWallet: true,
    isWalletConnectionPending: false,
    hasActiveWalletAddress: Boolean(address),
    hasValidWalletAuth: true,
    isSigningOutAll: false,
    isAuthenticated: true,
    connectionState: "connected",
    walletState: address
      ? { status: "connected", address }
      : { status: "disconnected" },
    hasInitializationError: false,
    initializationError: undefined,
    connectedAccounts: [],
    seizeSwitchConnectedAccount: jest.fn(),
    seizeAddConnectedAccount: jest.fn(),
    canAddConnectedAccount: false,
    connectedAccountUnreadNotifications: {},
    ...overrides,
  };
}

function createAuthContext(
  overrides: Partial<AuthContextType> = {}
): AuthContextType {
  return {
    connectedProfile: profileBase,
    isAuthenticated: true,
    fetchingProfile: false,
    connectionStatus: ProfileConnectedStatus.HAVE_PROFILE,
    receivedProfileProxies: [profileProxy],
    activeProfileProxy: null,
    showWaves: true,
    sessionUpgradeRequired: false,
    requestAuth: jest.fn().mockResolvedValue({ success: true }),
    requestSessionUpgrade: jest.fn().mockResolvedValue({ success: true }),
    setToast: jest.fn(),
    setActiveProfileProxy: jest.fn().mockResolvedValue(true),
    ...overrides,
  };
}

function renderWebSidebar(options: RenderOptions) {
  const setToast = jest.fn();
  mockConnect.mockReturnValue(
    createConnectContext({
      address: options.address ?? "0xabc",
      isAuthenticated: true,
      hasValidWalletAuth: true,
      isConnected: true,
      connectedAccounts: options.connectedAccounts ?? [],
      connectedAccountUnreadNotifications: {},
      canAddConnectedAccount: false,
      seizeConnect: jest.fn(),
      seizeConnectFresh: jest.fn().mockResolvedValue(undefined),
      seizeAddConnectedAccount: jest.fn(),
      seizeDisconnect: jest.fn().mockResolvedValue(undefined),
      seizeDisconnectAndLogout: jest.fn().mockResolvedValue(undefined),
      seizeDisconnectAndLogoutAll: jest.fn().mockResolvedValue(undefined),
      seizeSwitchConnectedAccount:
        options.seizeSwitchConnectedAccount ?? jest.fn(),
    })
  );
  mockUseChainSwitcher.mockReturnValue({
    chains: [mainnet],
    currentChainName: "Ethereum",
    nextChainName: "Polygon",
    switchToNextChain: jest.fn(() => false),
  });

  render(
    <AuthContext.Provider value={createAuthContext({ setToast })}>
      <WebSidebarUser
        isCollapsed={options.isCollapsed ?? false}
        profile={profileBase}
      />
    </AuthContext.Provider>
  );

  return { setToast };
}

function renderDropdown(options: RenderOptions) {
  const connectContext = createConnectContext({
    address: options.address,
    isAuthenticated: options.isAuthenticated ?? !!options.address,
    isConnected: options.isConnected ?? Boolean(options.address),
    connectedAccounts: options.connectedAccounts ?? [],
    canAddConnectedAccount: options.canAddConnectedAccount ?? false,
    seizeAddConnectedAccount: options.seizeAddConnectedAccount || jest.fn(),
    seizeConnect: options.seizeConnect || jest.fn(),
    seizeConnectFresh:
      options.seizeConnectFresh || jest.fn().mockResolvedValue(undefined),
    seizeDisconnect:
      options.seizeDisconnect || jest.fn().mockResolvedValue(undefined),
    seizeDisconnectAndLogout:
      options.seizeDisconnectAndLogout ||
      jest.fn().mockResolvedValue(undefined),
    seizeDisconnectAndLogoutAll:
      options.seizeDisconnectAndLogoutAll ||
      jest.fn().mockResolvedValue(undefined),
    seizeSwitchConnectedAccount:
      options.seizeSwitchConnectedAccount || jest.fn(),
  });
  mockConnect.mockReturnValue(connectContext);
  const authValue = createAuthContext({
    requestSessionUpgrade:
      options.requestSessionUpgrade ||
      jest.fn().mockResolvedValue({ success: true }),
    sessionUpgradeRequired: options.sessionUpgradeRequired ?? false,
    setToast: jest.fn(),
    ...(options.receivedProfileProxies === undefined
      ? {}
      : { receivedProfileProxies: options.receivedProfileProxies }),
    ...(options.activeProfileProxy === undefined
      ? {}
      : { activeProfileProxy: options.activeProfileProxy }),
  });
  mockUseChainSwitcher.mockReturnValue({
    chains: (options.chains ?? []) as ReturnType<
      typeof useChainSwitcher
    >["chains"],
    currentChainName: options.currentChainName ?? "Ethereum",
    nextChainName: options.nextChainName ?? "Polygon",
    switchToNextChain: options.switchToNextChain || jest.fn(() => false),
  });
  const onClose = jest.fn();
  const rendered = render(
    <AuthContext.Provider value={authValue}>
      <HeaderUserMenuDropdown
        key="first"
        isOpen
        artworkDocumentationEnabled={
          options.artworkDocumentationEnabled ?? false
        }
        profile={options.profile ?? profileBase}
        onClose={onClose}
        onOpenConnect={options.onOpenConnect}
      />
    </AuthContext.Provider>
  );
  return {
    rendered,
    authValue,
    onClose,
    ...authValue,
    ...connectContext,
  };
}

afterEach(() => jest.clearAllMocks());

describe("HeaderUserMenuDropdown", () => {
  describe("from the identity freeze", () => {
    const withActions = (
      id: string,
      types: readonly ApiProfileProxyActionType[]
    ): ApiProfileProxy => ({
      ...profileProxy,
      id,
      actions: types.map(
        (action_type, index) =>
          ({ id: `${id}-${index}`, action_type }) as ApiProfileProxyAction
      ),
    });
    const ratingsOnly = withActions("ratings-only", [
      ApiProfileProxyActionType.AllocateRep,
      ApiProfileProxyActionType.AllocateCic,
    ]);
    const waveDrops = withActions("wave-drops", [
      ApiProfileProxyActionType.AllocateRep,
      ApiProfileProxyActionType.RateWaveDrop,
    ]);

    let paused: jest.SpyInstance;
    beforeEach(() => {
      paused = jest
        .spyOn(identityMovePhase, "useIdentityEditingPaused")
        .mockReturnValue(true);
    });
    afterEach(() => paused.mockRestore());

    it("leaves out a received proxy with only REP and NIC actions", () => {
      renderDropdown({ receivedProfileProxies: [ratingsOnly] });
      expect(screen.queryByTestId("item")).toBeNull();
    });

    it("keeps a received proxy with another action", () => {
      renderDropdown({ receivedProfileProxies: [ratingsOnly, waveDrops] });
      expect(screen.getAllByTestId("item")).toHaveLength(1);
    });

    it("keeps the proxy in use, so you can see it and switch back", () => {
      renderDropdown({
        receivedProfileProxies: [ratingsOnly],
        activeProfileProxy: ratingsOnly,
      });
      expect(screen.getAllByTestId("item")).toHaveLength(1);
    });
  });

  it("disables primary and proxy rows until a failed switch finishes", async () => {
    const pending = createDeferredPromise<boolean>();
    const { setActiveProfileProxy, onClose } = renderDropdown({});
    jest.mocked(setActiveProfileProxy).mockReturnValueOnce(pending.promise);
    const primary = screen.getByRole("button", { name: /alice/ });
    fireEvent.click(primary);
    expect(primary).toBeDisabled();
    expect(screen.getByTestId("item")).toBeDisabled();
    await act(async () => pending.resolve(false));
    await waitFor(() => expect(primary).toBeEnabled());
    expect(screen.getByTestId("item")).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "closes the profile menu only when switching succeeds (%s)",
    async (success) => {
      const { setActiveProfileProxy, onClose } = renderDropdown({});
      jest.mocked(setActiveProfileProxy).mockResolvedValueOnce(success);
      fireEvent.click(screen.getByRole("button", { name: /alice/ }));
      await waitFor(() => {
        expect(setActiveProfileProxy).toHaveBeenCalledWith(null);
        expect(screen.getByRole("button", { name: /alice/ })).toBeEnabled();
      });
      expect(onClose).toHaveBeenCalledTimes(success ? 1 : 0);
    }
  );

  it("shows profile handle as label", () => {
    renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
    });
    expect(screen.getByText("alice")).toBeInTheDocument();
  });

  it("requests the 200x200 derivative of a CDN profile picture", () => {
    renderDropdown({
      profile: { ...profileBase, pfp: CDN_AVATAR_URL },
      address: "0xabc",
      isConnected: true,
    });
    expect(getRequestedImageSrc(screen.getByAltText("alice avatar"))).toContain(
      scaledAvatarPath(ImageScale.W_200_H_200)
    );
  });

  it("renders Profile and Preferences as separate links in one row", () => {
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
    });

    const profileLink = screen.getByRole("link", { name: "Profile" });
    const preferencesLink = screen.getByRole("link", {
      name: "Preferences",
    });
    const logoutButton = screen.getByRole("button", { name: "Logout" });
    expect(profileLink).toHaveAttribute("href", "/alice");
    expect(profileLink).not.toHaveAttribute("title");
    expect(profileLink).toHaveClass("tw-grid-cols-[1.5rem_minmax(0,1fr)]");
    expect(profileLink).toHaveClass("tw-flex-1", "tw-border-none");
    expect(logoutButton).toHaveClass("tw-grid-cols-[1.5rem_minmax(0,1fr)]");
    expect(preferencesLink).toHaveAttribute("href", "/preferences");
    expect(preferencesLink).toHaveClass(
      "tw-size-11",
      "tw-rounded-lg",
      "tw-border-none"
    );
    expect(profileLink.parentElement).toBe(preferencesLink.parentElement);
    expect(profileLink.parentElement).toHaveClass("tw-flex", "tw-gap-2");
    expect(profileLink.parentElement?.parentElement).toBe(
      logoutButton.parentElement
    );
    expect(
      profileLink.compareDocumentPosition(preferencesLink) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      preferencesLink.compareDocumentPosition(logoutButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(profileLink);
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps WatchTower out of the user menu", () => {
    renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
    });

    expect(
      screen.queryByRole("link", { name: /WatchTower/i })
    ).not.toBeInTheDocument();
  });

  it("links to Preferences from the desktop account menu", () => {
    renderWebSidebar({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
    });

    fireEvent.click(screen.getByRole("button", { name: /account.*menu/i }));
    expect(screen.getByRole("link", { name: "Preferences" })).toHaveAttribute(
      "href",
      "/preferences"
    );
  });

  it("uses a full-width divider between Connect Wallet and Connect Device", () => {
    const onOpenConnect = jest.fn();
    renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: false,
      onOpenConnect,
    });

    const connectWalletButton = screen.getByRole("button", {
      name: "Connect Wallet",
    });
    const connectDeviceButton = screen.getByRole("button", {
      name: "Connect Device",
    });
    expect(connectDeviceButton.querySelector("svg")).toHaveAttribute(
      "viewBox",
      "1 2 20 20"
    );
    expect(connectDeviceButton.querySelector("path")).toHaveAttribute(
      "d",
      "M16.9 8.5V6.5a1.8 1.8 0 0 0-1.8-1.8H4.2a1.8 1.8 0 0 0-1.8 1.8v6.4a1.8 1.8 0 0 0 1.8 1.8h7.1"
    );
    expect(connectDeviceButton).not.toHaveAttribute("title");
    expect(connectWalletButton).toHaveClass(
      "tw-grid-cols-[1.5rem_minmax(0,1fr)]"
    );
    expect(connectDeviceButton).toHaveClass(
      "tw-grid-cols-[1.5rem_minmax(0,1fr)]"
    );
    expect(connectWalletButton.parentElement).toBe(
      connectDeviceButton.parentElement
    );
    expect(connectWalletButton.closest("ul")).toHaveClass("tw-divide-y-2");
    const connectionActionsDivider = screen.getByTestId(
      "connection-actions-divider"
    );
    expect(connectionActionsDivider).toHaveClass(
      "-tw-mx-2",
      "tw-border-t",
      "tw-border-iron-700"
    );
    expect(
      connectWalletButton.compareDocumentPosition(connectionActionsDivider) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      connectionActionsDivider.compareDocumentPosition(connectDeviceButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(connectDeviceButton);
    expect(onOpenConnect).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
  });

  it("opens the connect modal through the desktop account menu", () => {
    mockConnect.mockReturnValue(
      createConnectContext({
        address: "0xabc",
        isAuthenticated: true,
        hasValidWalletAuth: true,
        isConnected: true,
        connectedAccounts: [],
        connectedAccountUnreadNotifications: {},
        canAddConnectedAccount: false,
        seizeConnect: jest.fn(),
        seizeConnectFresh: jest.fn().mockResolvedValue(undefined),
        seizeAddConnectedAccount: jest.fn(),
        seizeDisconnect: jest.fn().mockResolvedValue(undefined),
        seizeDisconnectAndLogout: jest.fn().mockResolvedValue(undefined),
        seizeDisconnectAndLogoutAll: jest.fn().mockResolvedValue(undefined),
        seizeSwitchConnectedAccount: jest.fn(),
      })
    );
    mockUseChainSwitcher.mockReturnValue({
      chains: [mainnet],
      currentChainName: "Ethereum",
      nextChainName: "Polygon",
      switchToNextChain: jest.fn(() => false),
    });

    render(
      <AuthContext.Provider value={createAuthContext()}>
        <WebSidebarUser isCollapsed={false} profile={profileBase} />
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /account.*menu/i }));
    fireEvent.click(screen.getByRole("button", { name: "Connect Device" }));

    expect(
      screen.getByRole("dialog", { name: "Connect Device modal" })
    ).toBeInTheDocument();
  });

  it("switches to the next profile on a desktop sidebar double-click", () => {
    jest.useFakeTimers();
    const seizeSwitchConnectedAccount = jest.fn();
    renderWebSidebar({
      connectedAccounts: [
        connectedAccount("0xabc", true),
        connectedAccount("0xdef", false),
      ],
      seizeSwitchConnectedAccount,
    });

    const profileButton = screen.getByRole("button", {
      name: /double-click to switch profiles/i,
    });
    fireEvent.click(profileButton);
    expect(profileButton).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(profileButton);

    expect(seizeSwitchConnectedAccount).toHaveBeenCalledWith("0xdef");
    expect(profileButton).toHaveAttribute("aria-expanded", "false");
    jest.useRealTimers();
  });

  it("closes the desktop account menu when the next click is after the switch window", () => {
    jest.useFakeTimers();
    const seizeSwitchConnectedAccount = jest.fn();
    renderWebSidebar({
      connectedAccounts: [
        connectedAccount("0xabc", true),
        connectedAccount("0xdef", false),
      ],
      seizeSwitchConnectedAccount,
    });

    const profileButton = screen.getByRole("button", {
      name: /double-click to switch profiles/i,
    });
    fireEvent.click(profileButton);

    expect(profileButton).toHaveAttribute("aria-expanded", "true");
    act(() => {
      jest.advanceTimersByTime(PROFILE_DOUBLE_ACTIVATE_DELAY_MS);
    });

    expect(PROFILE_DOUBLE_ACTIVATE_DELAY_MS).toBe(400);
    expect(profileButton).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(profileButton);

    expect(profileButton).toHaveAttribute("aria-expanded", "false");
    expect(seizeSwitchConnectedAccount).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it("opens immediately without profile switching when only one profile is connected", () => {
    const seizeSwitchConnectedAccount = jest.fn();
    renderWebSidebar({
      connectedAccounts: [connectedAccount("0xabc", true)],
      seizeSwitchConnectedAccount,
    });

    const profileButton = screen.getByRole("button", {
      name: "Open account and profiles menu",
    });
    fireEvent.click(profileButton);

    expect(profileButton).toHaveAttribute("aria-expanded", "true");
    expect(seizeSwitchConnectedAccount).not.toHaveBeenCalled();
  });

  it.each([
    [false, "Conectar monedero"],
    [true, "Desconectar monedero"],
  ] as const)(
    "matches the wallet action name to its translated label (connected: %s)",
    async (isConnected, label) => {
      await loadLocaleMessages("es-ES");
      try {
        act(() => setLanguagePreference("es-ES"));
        renderDropdown({
          address: "0xabc",
          isConnected,
          profile: { ...profileBase, pfp: CDN_AVATAR_URL },
          chains: [
            { id: 1, name: "Ethereum" },
            { id: 137, name: "Polygon" },
          ],
          nextChainName: "Polygon",
        });
        const wallet = screen.getByRole("button", { name: label });
        expect(screen.getByAltText("Avatar de alice")).toHaveAttribute(
          "lang",
          "es-ES"
        );
        expect(wallet).toHaveTextContent(label);
        expect(wallet).toHaveAttribute("aria-label", label);
        if (isConnected) {
          const name = "Cambiar a Polygon";
          const changeChain = screen.getByRole("button", { name });
          expect(changeChain).toHaveTextContent(name);
          expect(changeChain).toHaveAttribute("aria-label", name);
        }
      } finally {
        act(() => setLanguagePreference(null));
      }
    }
  );

  it("connects wallet when not connected", async () => {
    const seizeConnectFresh = jest.fn().mockResolvedValue(undefined);
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: false,
      seizeConnectFresh,
    });
    fireEvent.click(screen.getByRole("button", { name: "Connect Wallet" }));
    await waitFor(() => {
      expect(seizeConnectFresh).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("disconnects wallet when connected", async () => {
    const seizeDisconnect = jest.fn().mockResolvedValue(undefined);
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      seizeDisconnect,
    });
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Wallet" }));
    await waitFor(() => {
      expect(seizeDisconnect).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("starts authentication upgrade when legacy session action is shown", async () => {
    const requestSessionUpgrade = jest.fn().mockResolvedValue({
      success: false,
    });
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      requestSessionUpgrade,
      sessionUpgradeRequired: true,
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Upgrade Authentication" })
    );

    await waitFor(() => {
      expect(requestSessionUpgrade).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("keeps manual authentication upgrade available while wallet is disconnected", () => {
    renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: false,
      sessionUpgradeRequired: true,
    });

    expect(
      screen.getByRole("button", { name: "Connect Wallet" })
    ).toBeInTheDocument();
    expect(screen.getByText("Connect Wallet")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Upgrade Authentication" })
    ).toBeInTheDocument();
  });

  it("shows switch chain control when wallet is connected and multiple chains exist", () => {
    const switchToNextChain = jest.fn(() => true);
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      chains: [
        { id: 1, name: "Ethereum" },
        { id: 137, name: "Polygon" },
      ],
      currentChainName: "Ethereum",
      nextChainName: "Polygon",
      switchToNextChain,
    });

    expect(screen.getByText("Network: Ethereum")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Switch to Polygon" }));

    expect(switchToNextChain).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("falls back to wallet display when no handle", () => {
    const profile = { ...profileBase, handle: null };
    renderDropdown({ profile, address: "0xabc", isConnected: true });
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });

  it("shows add account action when at least one connected account is present", async () => {
    const seizeAddConnectedAccount = jest.fn();
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      connectedAccounts: [connectedAccount("0xabc", true)],
      canAddConnectedAccount: true,
      seizeAddConnectedAccount,
    });

    expect(screen.getByTestId("connected-accounts")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add profile" }));
    await waitFor(() => {
      expect(seizeAddConnectedAccount).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("moves multi-profile sign out all to the profiles header", async () => {
    const seizeDisconnectAndLogoutAll = jest.fn().mockResolvedValue(undefined);
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      connectedAccounts: [
        connectedAccount("0xabc", true),
        connectedAccount("0xdef", false),
      ],
      seizeDisconnectAndLogoutAll,
    });

    expect(
      screen.queryByRole("button", { name: "Sign Out All Profiles" })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out all" }));

    await waitFor(() => {
      expect(seizeDisconnectAndLogoutAll).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("keeps Logout available for multiple profiles", async () => {
    const seizeDisconnectAndLogout = jest.fn().mockResolvedValue(undefined);
    const { onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      connectedAccounts: [
        connectedAccount("0xabc", true),
        connectedAccount("0xdef", false),
      ],
      seizeDisconnectAndLogout,
    });

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => {
      expect(seizeDisconnectAndLogout).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it.each([
    [
      "Add profile",
      "seizeAddConnectedAccount",
      "No se pudo añadir la cuenta conectada. Inténtalo de nuevo.",
    ],
    [
      "Desconectar monedero",
      "seizeDisconnect",
      "No se pudo desconectar el monedero. Inténtalo de nuevo.",
    ],
    [
      "Actualizar autenticación",
      "requestSessionUpgrade",
      "No se pudo iniciar la actualización de la autenticación. Inténtalo de nuevo.",
    ],
  ] as const)(
    "keeps the menu open and translates the %s error",
    async (label, action, message) => {
      await loadLocaleMessages("es-ES");
      const failure = jest.fn(() => {
        throw new Error("Account action failed");
      });
      const log = jest.spyOn(console, "error").mockImplementation(() => {});
      try {
        act(() => setLanguagePreference("es-ES"));
        const { setToast, onClose } = renderDropdown({
          address: "0xabc",
          isConnected: true,
          connectedAccounts: [connectedAccount("0xabc", true)],
          canAddConnectedAccount: true,
          sessionUpgradeRequired: true,
          [action]: failure,
        });
        fireEvent.click(screen.getByRole("button", { name: label }));
        await waitFor(() => {
          expect(setToast).toHaveBeenCalledWith({ type: "error", message });
        });
        expect(failure).toHaveBeenCalledTimes(1);
        expect(log).toHaveBeenCalledWith(message, expect.any(Error));
        expect(onClose).not.toHaveBeenCalled();
      } finally {
        log.mockRestore();
        act(() => setLanguagePreference(null));
      }
    }
  );

  it("shows an error toast when switching account fails", async () => {
    const seizeSwitchConnectedAccount = jest.fn().mockImplementation(() => {
      throw new Error("Switch failed");
    });

    const { setToast, onClose } = renderDropdown({
      profile: profileBase,
      address: "0xabc",
      isConnected: true,
      connectedAccounts: [
        connectedAccount("0xabc", true),
        connectedAccount("0xdef", false),
      ],
      seizeSwitchConnectedAccount,
    });

    fireEvent.click(screen.getByRole("button", { name: "Switch" }));

    await waitFor(() => {
      expect(seizeSwitchConnectedAccount).toHaveBeenCalledWith("0xdef");
      expect(setToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          message: "Failed to switch connected account. Please try again.",
        })
      );
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});

it("reveals documentation when access resolves in an open menu and removes revoked access", () => {
  const { rendered, authValue, onClose } = renderDropdown({
    address: "0xabc",
    artworkDocumentationEnabled: false,
  });
  const menu = (enabled: boolean) => (
    <AuthContext.Provider value={authValue}>
      <HeaderUserMenuDropdown
        key="first"
        isOpen
        profile={profileBase}
        onClose={onClose}
        artworkDocumentationEnabled={enabled}
      />
    </AuthContext.Provider>
  );
  expect(
    screen.queryByRole("link", { name: "My artwork documentation" })
  ).not.toBeInTheDocument();
  rendered.rerender(menu(true));
  expect(
    screen.getByRole("link", { name: "My artwork documentation" })
  ).toBeInTheDocument();
  rendered.rerender(menu(false));
  expect(
    screen.queryByRole("link", { name: "My artwork documentation" })
  ).not.toBeInTheDocument();
});
