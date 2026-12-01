import SignedMessagesNotice from "@/components/device-signing/SignedMessagesNotice";
import { dismissSignedMessagesNotice } from "@/components/device-signing/signedMessagesNoticeStorage";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import { fireEvent, render, screen } from "@testing-library/react";

const NOW = Date.UTC(2026, 11, 1, 12, 0);
const DAY = 86_400_000;
const ADDRESS = "0x1111111111111111111111111111111111111111";
const OWN_KEY = `0x${"aa".repeat(32)}`;

jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => true,
}));

let mockProxy: object | null = null;
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    requestSignedMessagesGrant: jest.fn(),
    setToast: jest.fn(),
    isAuthenticated: true,
    activeProfileProxy: mockProxy,
  }),
}));

// Null when this browser can't sign: no Ed25519, or a proxy session.
let mockAccount: string | null = ADDRESS;
jest.mock("@/hooks/device-signing/useSignedMessagesAccount", () => ({
  useSignedMessagesAccount: () => mockAccount,
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: ADDRESS,
    canSignActiveWallet: true,
    connectedAccounts: [],
    isWalletConnectionPending: false,
    seizeConnectFresh: async () => undefined,
    seizeConnectOpen: false,
  }),
}));

jest.mock("@/hooks/device-signing/useSignedMessagesWallet", () => ({
  useSignedMessagesWallet: () => ({
    isRemoteWallet: false,
    networkName: "Ethereum",
    isNetworkSupported: () => true,
    switchNetwork: async () => "switched",
  }),
}));

jest.mock("@/components/auth/signedMessagesTestSigner", () => ({
  hasLocalTestSigner: () => false,
}));

jest.mock("@/utils/monitoring/signedMessagesEnableMonitoring", () => ({
  reportSignedMessagesEnable: jest.fn(),
}));

jest.mock("@/hooks/device-signing/useMinuteClock", () => ({
  useMinuteClock: () => NOW,
}));

let mockEd25519 = true;
jest.mock("@/lib/device-signing/ed25519", () => ({
  ...jest.requireActual("@/lib/device-signing/ed25519"),
  isEd25519Supported: async () => mockEd25519,
}));

let mockLocal: {
  loaded: boolean;
  grant: ApiDeviceGrant | null;
  publicKeys: string[];
};
jest.mock("@/hooks/device-signing/useLocalDeviceKeys", () => ({
  useLocalDeviceKeys: () => mockLocal,
}));

jest.mock("@/hooks/device-signing/useDeviceSecurityNotices", () => ({
  deviceSecurityNoticeKey: () => "",
  useDeviceSecurityNotices: () => ({ notices: null, removeNotice: jest.fn() }),
}));

jest.mock("@/hooks/device-signing/useDeviceGrants", () => ({
  useDeviceGrants: () => ({ data: [] }),
  useAcknowledgeDeviceGrant: () => ({
    acknowledge: jest.fn(),
    isAcknowledging: false,
  }),
  useRevokeDeviceGrant: () => ({ revoke: jest.fn(), isRevoking: false }),
}));

const grant = (expiresAt: number): ApiDeviceGrant =>
  ({
    id: `0x${"1".repeat(64)}`,
    wallet: ADDRESS,
    key_type: "ed25519",
    device_key: OWN_KEY,
    scopes: ["post", "edit", "delete", "react"],
    device_label: "Chrome on macOS",
    domain: "6529.io",
    issued_at: NOW - DAY,
    expires_at: expiresAt,
    created_at: NOW - DAY,
    revoked_at: null,
    last_used_at: null,
  }) as ApiDeviceGrant;

const SIGN_IN_AGAIN = "Sign in again once on this device to post here";
const BROWSER_LINE =
  "Your browser can't sign posts yet. Update it to post in this wave.";

describe("SignedMessagesNotice in a wave that needs this device's signature", () => {
  beforeEach(() => {
    localStorage.clear();
    mockProxy = null;
    mockAccount = ADDRESS;
    mockEd25519 = true;
    mockLocal = { loaded: true, grant: null, publicKeys: [OWN_KEY] };
  });

  it("asks to sign in again while the composer holds a draft, with no dismiss", () => {
    const setup = jest.fn();
    window.addEventListener("6529:device-setup", setup, { once: true });
    render(<SignedMessagesNotice composerEmpty={false} signingRequired />);

    expect(screen.getByRole("region", { name: SIGN_IN_AGAIN })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(setup).toHaveBeenCalledWith(
      expect.objectContaining({ detail: "posts" })
    );
  });

  it("shows even after the turn-on notice was dismissed", () => {
    dismissSignedMessagesNotice(ADDRESS, NOW);
    const { rerender } = render(<SignedMessagesNotice composerEmpty />);
    expect(screen.queryByTestId("signed-messages-notice")).toBeNull();

    rerender(<SignedMessagesNotice composerEmpty signingRequired />);
    expect(screen.getByRole("region", { name: SIGN_IN_AGAIN })).toBeVisible();
  });

  it("asks the same for a grant that has ended", () => {
    mockLocal = {
      loaded: true,
      grant: grant(NOW - DAY),
      publicKeys: [OWN_KEY],
    };
    render(<SignedMessagesNotice composerEmpty={false} signingRequired />);

    expect(screen.getByRole("region", { name: SIGN_IN_AGAIN })).toBeVisible();
  });

  it("hides once this browser holds a grant that can sign", () => {
    mockLocal = {
      loaded: true,
      grant: grant(NOW + 100 * DAY),
      publicKeys: [OWN_KEY],
    };
    render(<SignedMessagesNotice composerEmpty signingRequired />);

    expect(screen.queryByTestId("signed-messages-notice")).toBeNull();
    expect(screen.queryByText(SIGN_IN_AGAIN)).toBeNull();
  });

  it("says a browser without Ed25519 can't sign posts yet", async () => {
    mockEd25519 = false;
    mockAccount = null;
    render(<SignedMessagesNotice composerEmpty signingRequired />);

    expect(await screen.findByText(BROWSER_LINE)).toBeVisible();
    expect(screen.queryByText(SIGN_IN_AGAIN)).toBeNull();
  });

  it("keeps the browser line out of waves that take unsigned posts, and out of proxy sessions", async () => {
    mockEd25519 = false;
    mockAccount = null;
    const { rerender } = render(<SignedMessagesNotice composerEmpty />);
    await Promise.resolve();
    expect(screen.queryByText(BROWSER_LINE)).toBeNull();

    mockProxy = { id: "proxy" };
    rerender(<SignedMessagesNotice composerEmpty signingRequired />);
    await Promise.resolve();
    expect(screen.queryByText(BROWSER_LINE)).toBeNull();
  });
});
