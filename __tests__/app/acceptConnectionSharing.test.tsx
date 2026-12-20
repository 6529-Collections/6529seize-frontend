import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { Capacitor } from "@capacitor/core";
import React, { act, useMemo } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import AcceptConnectionSharingPage from "@/app/accept-connection-sharing/page.client";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useRouter, useSearchParams } from "next/navigation";
import {
  persistSessionResponse,
  redeemConnectionShare,
} from "@/services/auth/session-v2.utils";
import { commonApiPost } from "@/services/api/common-api";
import type {
  acceptConnectionDeviceSetup,
  ConnectionDeviceSetupOutcome,
} from "@/lib/device-signing/connection-setup";
import { reportConnectionShareSetup } from "@/utils/monitoring/connectionShareSetupMonitoring";
import {
  canStoreAnotherWalletAccount,
  getConnectedWalletAccounts,
  setAuthJwt,
} from "@/services/auth/auth.utils";

type DeviceSetupInput = Parameters<typeof acceptConnectionDeviceSetup>[0];
const mockAcceptDeviceSetup = jest.fn(
  async (_input: DeviceSetupInput): Promise<ConnectionDeviceSetupOutcome> =>
    "reused"
);
jest.mock("@/lib/device-signing/connection-setup", () => ({
  acceptConnectionDeviceSetup: (input: DeviceSetupInput) =>
    mockAcceptDeviceSetup(input),
}));
jest.mock("@/utils/monitoring/connectionShareSetupMonitoring", () => ({
  reportConnectionShareSetup: jest.fn(),
}));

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

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));

jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: jest.fn(() => ({ profile: null, isLoading: false })),
}));

jest.mock("@/components/nft-transfer/TransferModalPfp", () => ({
  __esModule: true,
  default: ({ alt }: { readonly alt: string }) => (
    <div data-testid="transfer-pfp">{alt}</div>
  ),
}));

jest.mock("@/services/auth/session-v2.utils", () => ({
  persistSessionResponse: jest.fn(),
  redeemConnectionShare: jest.fn(),
}));

jest.mock("@/services/auth/auth.utils", () => ({
  canStoreAnotherWalletAccount: jest.fn(() => true),
  getConnectedWalletAccounts: jest.fn(() => []),
  setAuthJwt: jest.fn(),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
}));

jest.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: jest.fn(() => false),
  },
  WebPlugin: class {
    readonly pluginName = "mock";
  },
  registerPlugin: jest.fn(() => ({
    get: jest.fn(),
    remove: jest.fn(),
    set: jest.fn(),
  })),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
}));

const TestProvider: React.FC<{
  children: React.ReactNode;
  setToast?: jest.Mock;
}> = ({ children, setToast = jest.fn() }) => {
  const setTitle = jest.fn();
  const authContextValue = useMemo(
    () => ({ setTitle, setToast }),
    [setTitle, setToast]
  );
  return (
    <AuthContext.Provider value={authContextValue as any}>
      {children}
    </AuthContext.Provider>
  );
};

const ACCEPT_CONNECTION_PATH = "/accept-connection-sharing";
const ADDRESS = "0x1234567890123456789012345678901234567890";
const OTHER_ADDRESS = "0x9999999999999999999999999999999999999999";
const ORIGINAL_USER_AGENT = navigator.userAgent;
const DESKTOP_APP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) 6529.io/1.0.0 Chrome/124.0.0.0 Electron/31.0.0 Safari/537.36";

function setUserAgent(userAgent: string) {
  Object.defineProperty(window.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });
}

/** Opens the page as the browser would: the URL and router agree. */
function openConnectionLink(query: string) {
  window.history.replaceState(null, "", `${ACCEPT_CONNECTION_PATH}?${query}`);
  (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(query));
}

describe("AcceptConnectionSharing page", () => {
  afterEach(() => {
    setUserAgent(ORIGINAL_USER_AGENT);
    window.history.replaceState(null, "", "/");
  });

  beforeEach(() => {
    mockAcceptDeviceSetup.mockReset();
    mockAcceptDeviceSetup.mockResolvedValue("reused");
    jest.mocked(reportConnectionShareSetup).mockClear();
    (useRouter as jest.Mock).mockReturnValue({ push: jest.fn() });
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams());
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
    (redeemConnectionShare as jest.Mock).mockReset();
    (persistSessionResponse as jest.Mock).mockReset();
    (persistSessionResponse as jest.Mock).mockResolvedValue(true);
    (commonApiPost as jest.Mock).mockReset();
    (setAuthJwt as jest.Mock).mockReset();
    (setAuthJwt as jest.Mock).mockReturnValue(true);
    (canStoreAnotherWalletAccount as jest.Mock).mockReturnValue(true);
    (getConnectedWalletAccounts as jest.Mock).mockReturnValue([]);
    (useSeizeConnectContext as jest.Mock).mockReturnValue({
      address: undefined,
      seizeDisconnectAndLogout: jest.fn(),
      seizeAcceptConnection: jest.fn(),
    });
  });

  it("updates the missing-parameters notice when the language changes", async () => {
    const view = render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    await screen.findByText(t("en-US", "acceptConnection.missingParameters"));
    try {
      act(() => {
        saveLanguagePreference("fr-FR");
      });
      expect(
        screen.getByText(t("fr-FR", "acceptConnection.missingParameters"))
      ).toBeInTheDocument();
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });

  it("shows missing parameters message when connection share code is missing", async () => {
    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    // The fragment, which may carry the code, is read after mount.
    expect(
      await screen.findByText(/Missing required parameters/)
    ).toBeInTheDocument();
  });

  it("includes provided address in the page", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams(
        `connection_share_code=abc12345&address=${ADDRESS}&role=client-role`
      )
    );
    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    expect(screen.getByText(/Incoming connection/)).toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(ADDRESS)).length).toBeGreaterThan(0);
  });

  it("does not redeem native connection shares in a web browser", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams(`connection_share_code=abc12345&address=${ADDRESS}`)
    );

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(
      screen.getByText(/Open this connection link in the 6529 mobile app/)
    ).toBeInTheDocument();
    expect(screen.queryByText("Accept connection")).not.toBeInTheDocument();
    expect(redeemConnectionShare).not.toHaveBeenCalled();
  });

  it("allows connection share accept UI in the native app", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams(`connection_share_code=abc12345&address=${ADDRESS}`)
    );

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(screen.getByText(/Incoming connection/)).toBeInTheDocument();
    expect(screen.getByText("Accept connection")).toBeInTheDocument();
  });

  it.each(["native", "desktop"])(
    "redeems and persists a %s connection-only session",
    async (target) => {
      const push = jest.fn();
      const seizeAcceptConnection = jest.fn();
      const seizeConnect = jest.fn();
      (useRouter as jest.Mock).mockReturnValue({ push });
      (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(
        target === "native"
      );
      if (target === "desktop") setUserAgent(DESKTOP_APP_USER_AGENT);
      (useSearchParams as jest.Mock).mockReturnValue(
        new URLSearchParams(`connection_share_code=abc12345&address=${ADDRESS}`)
      );
      (useSeizeConnectContext as jest.Mock).mockReturnValue({
        address: undefined,
        seizeDisconnectAndLogout: jest.fn(),
        seizeAcceptConnection,
        seizeConnect,
      });
      (redeemConnectionShare as jest.Mock).mockResolvedValue({
        client_type: target,
        address: ADDRESS,
        role: "server-role",
        access_token: "access-token",
        access_token_expires_at: "2026-06-10T00:00:00.000Z",
        native_refresh_token: "native-refresh-token",
        refresh_token_expires_at: "2026-07-10T00:00:00.000Z",
      });

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(
        screen.queryByText(/Open this connection link in the 6529 mobile app/)
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByText("Accept connection"));

      await waitFor(() =>
        expect(redeemConnectionShare).toHaveBeenCalledWith("abc12345", target)
      );
      expect(canStoreAnotherWalletAccount).toHaveBeenCalledWith(ADDRESS);
      expect(persistSessionResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          client_type: target,
          address: ADDRESS,
          role: "server-role",
          native_refresh_token: "native-refresh-token",
        })
      );
      expect(seizeAcceptConnection).toHaveBeenCalledWith(ADDRESS);
      expect(push).toHaveBeenCalledWith("/");
      expect(seizeConnect).not.toHaveBeenCalled();
      expect(mockAcceptDeviceSetup).not.toHaveBeenCalled();
    }
  );

  it("redeems a legacy desktop token connection share in the 6529 Desktop app", async () => {
    const push = jest.fn();
    const seizeAcceptConnection = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push });
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
    setUserAgent(DESKTOP_APP_USER_AGENT);
    openConnectionLink(
      `token=legacy-refresh&address=${ADDRESS}&role=client-role`
    );
    (useSeizeConnectContext as jest.Mock).mockReturnValue({
      address: undefined,
      seizeDisconnectAndLogout: jest.fn(),
      seizeAcceptConnection,
    });
    (commonApiPost as jest.Mock).mockResolvedValue({
      address: ADDRESS,
      token: "legacy-access-token",
    });

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    // The credential leaves the visible URL before the user acts on the page.
    expect(window.location.pathname).toBe(ACCEPT_CONNECTION_PATH);
    expect(window.location.search).toBe(`?address=${ADDRESS}&role=client-role`);
    fireEvent.click(screen.getByText("Accept connection"));

    await waitFor(() =>
      expect(commonApiPost).toHaveBeenCalledWith({
        endpoint: "auth/redeem-refresh-token",
        body: {
          address: ADDRESS,
          token: "legacy-refresh",
          role: "client-role",
        },
      })
    );
    expect(setAuthJwt).toHaveBeenCalledWith(
      ADDRESS,
      "legacy-access-token",
      "legacy-refresh",
      "client-role"
    );
    expect(redeemConnectionShare).not.toHaveBeenCalled();
    expect(persistSessionResponse).not.toHaveBeenCalled();
    expect(seizeAcceptConnection).toHaveBeenCalledWith(ADDRESS);
    expect(push).toHaveBeenCalledWith("/");
  });

  it.each([
    ["a web browser", false, ORIGINAL_USER_AGENT],
    ["the 6529 mobile app", true, ORIGINAL_USER_AGENT],
  ])(
    "does not redeem or store a legacy desktop token in %s",
    (_surface, isNativePlatform, userAgent) => {
      (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(
        isNativePlatform
      );
      setUserAgent(userAgent);
      openConnectionLink(
        `token=legacy-refresh&address=${ADDRESS}&role=client-role`
      );

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(
        screen.getByText(
          "This connection link can only be accepted in the 6529 Desktop Classic app."
        )
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Take me home" })
      ).toHaveAttribute("href", "/");
      expect(screen.queryByText("Accept connection")).not.toBeInTheDocument();
      expect(window.location.search).toBe(
        `?address=${ADDRESS}&role=client-role`
      );
      expect(commonApiPost).not.toHaveBeenCalled();
      expect(setAuthJwt).not.toHaveBeenCalled();
      expect(redeemConnectionShare).not.toHaveBeenCalled();
    }
  );

  it("does not accept a legacy token through a mobile share link in a web browser", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
    openConnectionLink(
      `connection_share_code=abc12345&token=legacy-refresh&address=${ADDRESS}`
    );

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(
      screen.getByText(
        "This connection link can only be accepted in the 6529 Desktop Classic app."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("Accept connection")).not.toBeInTheDocument();
    expect(window.location.search).toBe(`?address=${ADDRESS}`);
  });

  it("redeems only the share code when a mobile link also carries a legacy token in the native app", async () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    openConnectionLink(
      `connection_share_code=abc12345&token=legacy-refresh&address=${ADDRESS}`
    );
    (redeemConnectionShare as jest.Mock).mockResolvedValue({
      client_type: "native",
      address: ADDRESS,
      role: null,
      access_token: "access-token",
      access_token_expires_at: "2026-06-10T00:00:00.000Z",
      native_refresh_token: "native-refresh-token",
      refresh_token_expires_at: "2026-07-10T00:00:00.000Z",
    });

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(window.location.search).toBe(`?address=${ADDRESS}`);
    fireEvent.click(screen.getByText("Accept connection"));

    await waitFor(() =>
      expect(redeemConnectionShare).toHaveBeenCalledWith("abc12345", "native")
    );
    expect(commonApiPost).not.toHaveBeenCalled();
    expect(setAuthJwt).not.toHaveBeenCalled();
  });

  it("cleans the URL again when the same link is reopened on the mounted page", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    openConnectionLink(
      `connection_share_code=abc12345&address=${ADDRESS}&_t=1`
    );
    const { rerender } = render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    expect(window.location.search).toBe(`?address=${ADDRESS}&_t=1`);

    // A repeated deep link navigates to the same code with a new timestamp.
    openConnectionLink(
      `connection_share_code=abc12345&address=${ADDRESS}&_t=2`
    );
    rerender(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(window.location.search).toBe(`?address=${ADDRESS}&_t=2`);
    expect(screen.getByText("Accept connection")).toBeInTheDocument();
  });

  it("removes a mobile share code from the URL and still redeems it in the native app", async () => {
    const push = jest.fn();
    const historyLength = window.history.length;
    (useRouter as jest.Mock).mockReturnValue({ push });
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    openConnectionLink(
      `connection_share_code=abc12345&address=${ADDRESS}&_t=1`
    );
    window.history.replaceState(null, "", `${window.location.href}#top`);
    (redeemConnectionShare as jest.Mock).mockResolvedValue({
      client_type: "native",
      address: ADDRESS,
      role: null,
      access_token: "access-token",
      access_token_expires_at: "2026-06-10T00:00:00.000Z",
      native_refresh_token: "native-refresh-token",
      refresh_token_expires_at: "2026-07-10T00:00:00.000Z",
    });

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(window.location.search).toBe(`?address=${ADDRESS}&_t=1`);
    expect(window.location.hash).toBe("#top");
    // Replacing the entry must not add a history entry or navigate.
    expect(window.history.length).toBe(historyLength);
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Accept connection"));

    await waitFor(() =>
      expect(redeemConnectionShare).toHaveBeenCalledWith("abc12345", "native")
    );
    expect(push).toHaveBeenCalledWith("/");
  });

  it("waits for hydration before choosing the Desktop flow, without a hydration mismatch", async () => {
    setUserAgent(DESKTOP_APP_USER_AGENT);
    openConnectionLink(`token=legacy-refresh&address=${ADDRESS}`);
    const page = (
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(page);
    document.body.appendChild(container);

    // Server HTML cannot know the shell, so it offers neither outcome yet.
    expect(container.textContent).not.toContain("Accept connection");
    expect(container.textContent).not.toContain("6529 Desktop app");

    const onRecoverableError = jest.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, page, { onRecoverableError });
      });

      expect(container.textContent).toContain("Accept connection");
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(window.location.search).toBe(`?address=${ADDRESS}`);
    } finally {
      await act(async () => root?.unmount());
      container.remove();
    }
  });

  it("removes link credentials from the URL in a web browser", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
    openConnectionLink(`connection_share_code=abc12345&address=${ADDRESS}`);

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(
      screen.getByText(/Open this connection link in the 6529 mobile app/)
    ).toBeInTheDocument();
    expect(window.location.search).toBe(`?address=${ADDRESS}`);
  });

  it("rejects a legacy desktop token response for a different address", async () => {
    const push = jest.fn();
    const setToast = jest.fn();
    const seizeAcceptConnection = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push });
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
    setUserAgent(DESKTOP_APP_USER_AGENT);
    openConnectionLink(
      `token=legacy-refresh&address=${ADDRESS}&role=client-role`
    );
    (useSeizeConnectContext as jest.Mock).mockReturnValue({
      address: undefined,
      seizeDisconnectAndLogout: jest.fn(),
      seizeAcceptConnection,
    });
    (commonApiPost as jest.Mock).mockResolvedValue({
      address: OTHER_ADDRESS,
      token: "legacy-access-token",
    });

    render(
      <TestProvider setToast={setToast}>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    fireEvent.click(screen.getByText("Accept connection"));

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        message: "Invalid connection response",
        type: "error",
      })
    );
    expect(setAuthJwt).not.toHaveBeenCalled();
    expect(seizeAcceptConnection).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("does not show the current-profile notice when the incoming profile is already connected", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    (getConnectedWalletAccounts as jest.Mock).mockReturnValue([
      {
        address: ADDRESS,
        refreshToken: null,
        role: null,
        jwt: null,
        profileId: null,
        profileHandle: null,
      },
    ]);
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams(`connection_share_code=abc12345&address=${ADDRESS}`)
    );
    (useSeizeConnectContext as jest.Mock).mockReturnValue({
      address: ADDRESS,
      seizeDisconnectAndLogout: jest.fn(),
      seizeAcceptConnection: jest.fn(),
    });

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(screen.queryByText(/will stay available/)).not.toBeInTheDocument();
    expect(screen.getByText("Accept connection")).toBeInTheDocument();
  });

  it("does not burn a native connection share code when accepting a new profile would exceed the limit", () => {
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    (canStoreAnotherWalletAccount as jest.Mock).mockReturnValue(false);
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams(`connection_share_code=abc12345&address=${ADDRESS}`)
    );

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(
      screen.getByText("Connected profile limit reached")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You can keep up to 5 connected profiles/)
    ).toBeInTheDocument();
    expect(screen.getByText("Accept connection")).toBeDisabled();
    fireEvent.click(screen.getByText("Accept connection"));
    expect(canStoreAnotherWalletAccount).toHaveBeenCalledWith(ADDRESS);
    expect(redeemConnectionShare).not.toHaveBeenCalled();
    expect(persistSessionResponse).not.toHaveBeenCalled();
  });

  it("accepts an already-connected incoming profile even when no new profile slots remain", async () => {
    const push = jest.fn();
    const seizeAcceptConnection = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push });
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    (getConnectedWalletAccounts as jest.Mock).mockReturnValue([
      {
        address: ADDRESS,
        refreshToken: null,
        role: null,
        jwt: null,
        profileId: null,
        profileHandle: null,
      },
    ]);
    (canStoreAnotherWalletAccount as jest.Mock).mockReturnValue(true);
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams(`connection_share_code=abc12345&address=${ADDRESS}`)
    );
    (useSeizeConnectContext as jest.Mock).mockReturnValue({
      address: OTHER_ADDRESS,
      seizeDisconnectAndLogout: jest.fn(),
      seizeAcceptConnection,
    });
    (redeemConnectionShare as jest.Mock).mockResolvedValue({
      client_type: "native",
      address: ADDRESS,
      role: "server-role",
      access_token: "access-token",
      access_token_expires_at: "2026-06-10T00:00:00.000Z",
      native_refresh_token: "native-refresh-token",
      refresh_token_expires_at: "2026-07-10T00:00:00.000Z",
    });

    render(
      <TestProvider>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );

    expect(screen.queryByText(/will stay available/)).not.toBeInTheDocument();
    expect(
      screen.queryByText("Connected profile limit reached")
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Accept connection"));

    await waitFor(() =>
      expect(redeemConnectionShare).toHaveBeenCalledWith("abc12345", "native")
    );
    expect(persistSessionResponse).toHaveBeenCalled();
    expect(seizeAcceptConnection).toHaveBeenCalledWith(ADDRESS);
    expect(push).toHaveBeenCalledWith("/");
  });
  it.each(["native", "desktop"])(
    "imports shared setup in %s without connecting a wallet and removes the secret before paint",
    async (target) => {
      const push = jest.fn();
      const accept = jest.fn();
      const connect = jest.fn();
      (useRouter as jest.Mock).mockReturnValue({ push });
      (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(
        target === "native"
      );
      if (target === "desktop") setUserAgent(DESKTOP_APP_USER_AGENT);
      openConnectionLink(`connection_share_code=abc12345&address=${ADDRESS}`);
      window.history.replaceState(
        null,
        "",
        window.location.href + "#device_setup_key=private-unlock-secret"
      );
      (useSeizeConnectContext as jest.Mock).mockReturnValue({
        seizeAcceptConnection: accept,
        seizeConnect: connect,
      });
      (redeemConnectionShare as jest.Mock).mockResolvedValue({
        address: ADDRESS,
        access_token: "access-token",
        role: null,
        client_type: target,
        encrypted_device_setup: "v1.ciphertext",
      });
      render(
        <React.StrictMode>
          <TestProvider>
            <AcceptConnectionSharingPage />
          </TestProvider>
        </React.StrictMode>
      );
      expect(window.location.hash).toBe("");
      expect(window.location.search).not.toContain("connection_share_code");
      expect(await screen.findByText("Signed Posts")).toBeInTheDocument();
      expect(screen.getByText("Encrypted DMs")).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", { name: "Accept and enable both" })
      );
      await waitFor(() =>
        expect(mockAcceptDeviceSetup).toHaveBeenCalledWith({
          envelope: "v1.ciphertext",
          secret: "private-unlock-secret",
          wallet: ADDRESS,
          accessToken: "access-token",
          target,
          onStage: expect.any(Function),
        })
      );
      await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
      expect(accept).toHaveBeenCalledWith(ADDRESS);
      expect(connect).not.toHaveBeenCalled();
    }
  );

  it.each([
    {
      description: "the redeem response omits the setup",
      envelope: null,
      stage: "missing-envelope",
      result: "failed",
    },
    {
      description: "the encrypted setup cannot be opened",
      envelope: "v1.ciphertext",
      stage: "open-envelope",
      result: "failed",
    },
    {
      description: "setup reuses an earlier-suite device",
      envelope: "v1.ciphertext",
      stage: "read-local-device",
      result: "legacy-device",
    },
  ] as const)(
    "keeps the failure visible after sign-in when $description",
    async ({ envelope, stage, result }) => {
      const push = jest.fn();
      const accept = jest.fn();
      (useRouter as jest.Mock).mockReturnValue({ push });
      (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
      (useSeizeConnectContext as jest.Mock).mockReturnValue({
        seizeAcceptConnection: accept,
      });
      openConnectionLink(`connection_share_code=abc12345&address=${ADDRESS}`);
      window.history.replaceState(
        null,
        "",
        `${window.location.href}#device_setup_key=private-unlock-secret`
      );
      (redeemConnectionShare as jest.Mock).mockResolvedValue({
        address: ADDRESS,
        access_token: "access-token",
        role: null,
        client_type: "native",
        encrypted_device_setup: envelope,
      });
      mockAcceptDeviceSetup.mockImplementationOnce(async ({ onStage }) => {
        if (stage !== "missing-envelope") onStage?.(stage);
        if (result === "failed") throw new Error("Setup failed");
        return result;
      });

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Accept and enable both" })
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /Signed in, but device setup could not finish.*new setup link/i
      );
      expect(
        screen.getByRole("link", { name: "Take me home" })
      ).toHaveAttribute("href", "/");
      expect(
        screen.queryByRole("button", { name: "Accept and enable both" })
      ).not.toBeInTheDocument();
      expect(persistSessionResponse).toHaveBeenCalledTimes(1);
      expect(accept).toHaveBeenCalledWith(ADDRESS);
      expect(push).not.toHaveBeenCalled();
      expect(mockAcceptDeviceSetup).toHaveBeenCalledTimes(envelope ? 1 : 0);
      expect(reportConnectionShareSetup).toHaveBeenCalledWith(
        result,
        stage,
        "native"
      );
    }
  );

  it("keeps the accepted link's key across redemption and reports pending enrollment", async () => {
    const push = jest.fn();
    const setToast = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push });
    (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    openConnectionLink(
      `connection_share_code=abc12345&address=${ADDRESS}&_t=1`
    );
    window.history.replaceState(
      null,
      "",
      `${window.location.href}#device_setup_key=private-unlock-secret`
    );
    const response = {
      address: ADDRESS,
      access_token: "access-token",
      role: null,
      client_type: "native",
      encrypted_device_setup: "v1.ciphertext",
    };
    const redemption = Promise.withResolvers<typeof response>();
    (redeemConnectionShare as jest.Mock).mockReturnValue(redemption.promise);
    mockAcceptDeviceSetup.mockResolvedValueOnce("pending-enrollment");

    const { rerender } = render(
      <TestProvider setToast={setToast}>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept and enable both" })
    );
    expect(redeemConnectionShare).toHaveBeenCalledTimes(1);

    openConnectionLink(
      `connection_share_code=abc12345&address=${ADDRESS}&_t=2`
    );
    rerender(
      <TestProvider setToast={setToast}>
        <AcceptConnectionSharingPage />
      </TestProvider>
    );
    redemption.resolve(response);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(mockAcceptDeviceSetup).toHaveBeenCalledWith(
      expect.objectContaining({ secret: "private-unlock-secret" })
    );
    expect(setToast).toHaveBeenCalledWith({
      type: "info",
      message:
        "Signed in. Encrypted DMs are still being set up on this device.",
    });
  });

  describe("links must name the account they connect", () => {
    beforeEach(() => {
      (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
    });

    it.each([
      ["without an address", "connection_share_code=abc12345"],
      ["with an empty address", "connection_share_code=abc12345&address="],
      [
        "with a malformed address",
        "connection_share_code=abc12345&address=0x123",
      ],
      [
        "with a path in the address",
        "connection_share_code=abc12345&address=..%2F..%2Fauth%2Flogout",
      ],
    ])("shows the invalid-link state for a link %s", (_case, query) => {
      openConnectionLink(query);

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(
        screen.getByText("Missing required parameters")
      ).toBeInTheDocument();
      expect(screen.queryByText("Accept connection")).not.toBeInTheDocument();
      expect(window.location.search).not.toContain("connection_share_code");
      expect(redeemConnectionShare).not.toHaveBeenCalled();
    });

    it("shows the full address on the card", () => {
      openConnectionLink(`connection_share_code=abc12345&address=${ADDRESS}`);

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(screen.getByText(ADDRESS)).toBeInTheDocument();
    });

    it("refuses a redeemed session for another account", async () => {
      const setToast = jest.fn();
      const accept = jest.fn();
      const push = jest.fn();
      (useRouter as jest.Mock).mockReturnValue({ push });
      (useSeizeConnectContext as jest.Mock).mockReturnValue({
        seizeAcceptConnection: accept,
      });
      openConnectionLink(`connection_share_code=abc12345&address=${ADDRESS}`);
      (redeemConnectionShare as jest.Mock).mockResolvedValue({
        client_type: "native",
        address: OTHER_ADDRESS,
        role: null,
        access_token: "access-token",
        access_token_expires_at: "2026-06-10T00:00:00.000Z",
      });

      render(
        <TestProvider setToast={setToast}>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );
      fireEvent.click(screen.getByText("Accept connection"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message: "Invalid connection response",
          type: "error",
        })
      );
      expect(persistSessionResponse).not.toHaveBeenCalled();
      expect(accept).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    });

    it.each(["", "&address=0x123"])(
      "does not offer a Desktop refresh-token link whose address is invalid (%s)",
      (addressParam) => {
        setUserAgent(DESKTOP_APP_USER_AGENT);
        (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(false);
        openConnectionLink(`token=legacy-refresh${addressParam}`);

        render(
          <TestProvider>
            <AcceptConnectionSharingPage />
          </TestProvider>
        );

        expect(
          screen.getByText("Missing required parameters")
        ).toBeInTheDocument();
        expect(screen.queryByText("Accept connection")).not.toBeInTheDocument();
        expect(window.location.search).not.toContain("token");
        expect(commonApiPost).not.toHaveBeenCalled();
        expect(setAuthJwt).not.toHaveBeenCalled();
      }
    );
  });

  describe("share codes in the URL fragment", () => {
    beforeEach(() => {
      (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(true);
      (redeemConnectionShare as jest.Mock).mockResolvedValue({
        client_type: "native",
        address: ADDRESS,
        role: null,
        access_token: "access-token",
        access_token_expires_at: "2026-06-10T00:00:00.000Z",
      });
    });

    it("accepts a code that only the fragment carries and removes it", async () => {
      openConnectionLink(`address=${ADDRESS}&_t=1`);
      window.history.replaceState(
        null,
        "",
        `${window.location.href}#connection_share_code=fragment-code`
      );

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(window.location.hash).toBe("");
      fireEvent.click(await screen.findByText("Accept connection"));
      await waitFor(() =>
        expect(redeemConnectionShare).toHaveBeenCalledWith(
          "fragment-code",
          "native"
        )
      );
    });

    it("prefers the fragment code over a query code and keeps the setup key", async () => {
      openConnectionLink(
        `connection_share_code=query-code&address=${ADDRESS}&_t=1`
      );
      window.history.replaceState(
        null,
        "",
        `${window.location.href}#connection_share_code=fragment-code&device_setup_key=private-unlock-secret`
      );

      render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(window.location.hash).toBe("");
      expect(window.location.search).toBe(`?address=${ADDRESS}&_t=1`);
      fireEvent.click(
        await screen.findByRole("button", { name: "Accept and enable both" })
      );
      await waitFor(() =>
        expect(redeemConnectionShare).toHaveBeenCalledWith(
          "fragment-code",
          "native"
        )
      );
    });

    it("does not show the invalid state before the fragment is read", () => {
      openConnectionLink(`address=${ADDRESS}`);
      window.history.replaceState(
        null,
        "",
        `${window.location.href}#connection_share_code=fragment-code`
      );

      const { container } = render(
        <TestProvider>
          <AcceptConnectionSharingPage />
        </TestProvider>
      );

      expect(container.textContent).not.toContain(
        "Missing required parameters"
      );
    });
  });
});
