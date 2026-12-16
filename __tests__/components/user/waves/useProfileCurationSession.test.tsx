import { renderHook } from "@testing-library/react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useProfileCurationSession } from "@/components/user/waves/useProfileCurationSession";

const mockWallet = {
  address: "0x0000000000000000000000000000000000000529",
  connector: { id: "injected" },
};
const profile = {
  id: "alice",
  handle: "alice",
  primary_wallet: mockWallet.address,
} as ApiIdentity;
const mockAuth = {
  connectedProfile: profile,
  fetchingProfile: false,
  activeProfileProxy: null as unknown,
};
const mockSupported = jest.fn(() => false);
jest.mock("wagmi", () => ({
  WagmiContext: jest
    .requireActual<typeof import("react")>("react")
    .createContext({}),
}));
jest.mock("wagmi/actions", () => ({ getAccount: () => mockWallet }));
jest.mock("@/components/auth/Auth", () => ({ useAuth: () => mockAuth }));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => mockWallet.address,
}));
jest.mock("@/wagmiConfig/desktopBrowserWalletConnector", () => ({
  DESKTOP_BROWSER_WALLET_CONNECTOR_ID: "desktopBrowserWallet",
}));
jest.mock("@/lib/chain-waves/waveCreateWriters", () => ({
  desktopWaveUnavailable: (desktop: boolean) => desktop && !mockSupported(),
}));
jest.mock("@/components/user/waves/profileCurationNetwork", () => ({
  CurationSetupIssue: class extends Error {},
}));

beforeEach(() => {
  mockAuth.connectedProfile = profile;
  mockAuth.activeProfileProxy = null;
  mockWallet.address = profile.primary_wallet;
  mockWallet.connector.id = "injected";
  mockSupported.mockReturnValue(false);
});

it("does not let a proxy, another profile or an incompatible Desktop start a paid setup", () => {
  const { result, rerender } = renderHook(() =>
    useProfileCurationSession(profile, true)
  );
  mockAuth.activeProfileProxy = { id: "proxy" };
  rerender();
  expect(result.current).toThrow("changed");
  mockAuth.activeProfileProxy = null;
  mockAuth.connectedProfile = { ...profile, id: "other" };
  rerender();
  expect(result.current).toThrow("changed");
  mockAuth.connectedProfile = profile;
  mockWallet.connector.id = "desktopBrowserWallet";
  rerender();
  expect(result.current).toThrow("desktop");
  mockSupported.mockReturnValue(true);
  expect(result.current().inDesktop).toBe(true);
});

it("invalidates a running setup on account changes, profile switches and unmount", () => {
  const { result, rerender, unmount } = renderHook(() =>
    useProfileCurationSession(profile, true)
  );
  const session = result.current();
  session.assertCurrent();
  mockWallet.address = "0x0000000000000000000000000000000000000002";
  expect(session.assertCurrent).toThrow("changed");
  mockWallet.address = profile.primary_wallet;
  mockAuth.connectedProfile = { ...profile, id: "other" };
  rerender();
  expect(session.assertCurrent).toThrow("changed");
  unmount();
  expect(session.assertCurrent).toThrow("changed");
});
