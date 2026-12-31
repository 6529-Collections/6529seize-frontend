import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { SeizeConnectContext } from "@/components/auth/seizeConnectContextValue";
import { useProxyTdhSigner } from "@/components/user/proxy-tdh/useProxyTdhSigner";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

jest.mock("@/components/auth/authContext", () => ({
  useAuth: () => ({
    connectedProfile: mockConnected,
    activeProfileProxy: mockActiveProxy,
    fetchingProfile: mockFetching,
  }),
}));

let mockConnected: Partial<ApiIdentity> | null;
let mockActiveProxy: { id: string } | null;
let mockFetching: boolean;
let mockAddress: string | undefined;

const PROFILE: Partial<ApiIdentity> = {
  primary_wallet: "0xAAAA000000000000000000000000000000000001",
  wallets: [{ wallet: "0xaaaa000000000000000000000000000000000002" }],
};

const render = (address: string | undefined = mockAddress) =>
  renderHook(() => useProxyTdhSigner(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SeizeConnectContext.Provider
        value={
          {
            address,
            walletName: undefined,
            walletIcon: undefined,
            isSafeWallet: false,
          } as never
        }
      >
        {children}
      </SeizeConnectContext.Provider>
    ),
  });

/** Renders with no wallet connected at all (`address: undefined`). */
const renderDisconnected = () =>
  renderHook(() => useProxyTdhSigner(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SeizeConnectContext.Provider
        value={
          {
            address: undefined,
            walletName: undefined,
            walletIcon: undefined,
            isSafeWallet: false,
          } as never
        }
      >
        {children}
      </SeizeConnectContext.Provider>
    ),
  });

beforeEach(() => {
  mockConnected = PROFILE;
  mockActiveProxy = null;
  mockFetching = false;
  mockAddress = "0xaaaa000000000000000000000000000000000002";
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test/",
  });
});

afterEach(() => setTestPublicEnv({}));

describe("useProxyTdhSigner", () => {
  it("signs with the primary wallet of the signed-in identity, lowercased", () => {
    const { result } = render(PROFILE.primary_wallet);
    expect(result.current.wallet).toBe(
      "0xaaaa000000000000000000000000000000000001"
    );
  });

  it("signs with any other wallet of the identity, in any letter case", () => {
    const { result } = render("0xAAAA000000000000000000000000000000000002");
    expect(result.current.wallet).toBe(
      "0xaaaa000000000000000000000000000000000002"
    );
  });

  it("gives no signer when the connected wallet is not one of the identity's wallets", () => {
    const { result } = render("0xbbbb000000000000000000000000000000000009");
    expect(result.current.wallet).toBeNull();
    expect(result.current.identity).toBe(mockConnected);
  });

  it("gives no signer while the profile is still being fetched", () => {
    mockFetching = true;
    const { result } = render();
    expect(result.current.wallet).toBeNull();
  });

  it("gives no signer while a profile proxy is active", () => {
    mockActiveProxy = { id: "proxy-1" };
    const { result } = render();
    expect(result.current.wallet).toBeNull();
  });

  it("gives no signer with no signed-in identity, whatever wallet is connected", () => {
    mockConnected = null;
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.identity).toBeNull();
  });

  it("gives no signer with no connected wallet", () => {
    const { result } = renderDisconnected();
    expect(result.current.wallet).toBeNull();
  });

  it("gives no signer when the chain identity feature is off", () => {
    setTestPublicEnv({ NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "false" });
    const { result } = render();
    expect(result.current.wallet).toBeNull();
  });

  it("gives no signer when the gateway is not configured", () => {
    setTestPublicEnv({
      NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: undefined,
    } as never);
    const { result } = render();
    expect(result.current.wallet).toBeNull();
  });
});
