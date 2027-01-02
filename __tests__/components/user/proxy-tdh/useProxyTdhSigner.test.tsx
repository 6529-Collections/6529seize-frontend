import { renderHook } from "@testing-library/react";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { useProxyTdhSigner } from "@/components/user/proxy-tdh/useProxyTdhSigner";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { WagmiContext } from "wagmi";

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

jest.mock("wagmi/actions", () => ({
  getAccount: jest.fn(() => ({ address: mockWagmiAddress })),
}));

let mockConnected: Partial<ApiIdentity> | null;
let mockActiveProxy: { id: string } | null;
let mockFetching: boolean;
let mockWagmiAddress: string | undefined;
let mockConfigPresent = true;

const PROFILE: Partial<ApiIdentity> = {
  primary_wallet: "0xAAAA000000000000000000000000000000000001",
  wallets: [{ wallet: "0xaaaa000000000000000000000000000000000002" }],
};

const render = () =>
  renderHook(() => useProxyTdhSigner(), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <WagmiContext.Provider
        value={mockConfigPresent ? ({ chains: [] } as never) : (null as never)}
      >
        {children}
      </WagmiContext.Provider>
    ),
  });

beforeEach(() => {
  mockConnected = PROFILE;
  mockActiveProxy = null;
  mockFetching = false;
  mockConfigPresent = true;
  mockWagmiAddress = "0xaaaa000000000000000000000000000000000002";
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test/",
  });
});

afterEach(() => setTestPublicEnv({}));

describe("useProxyTdhSigner", () => {
  it("signs with the primary wallet of the signed-in identity, lowercased", () => {
    mockWagmiAddress = PROFILE.primary_wallet;
    const { result } = render();
    expect(result.current.wallet).toBe(
      "0xaaaa000000000000000000000000000000000001"
    );
    expect(result.current.stop).toBeNull();
  });

  it("signs with any other wallet of the identity, in any letter case", () => {
    mockWagmiAddress = "0xAAAA000000000000000000000000000000000002";
    const { result } = render();
    expect(result.current.wallet).toBe(
      "0xaaaa000000000000000000000000000000000002"
    );
    expect(result.current.stop).toBeNull();
  });

  it("reads the wallet from wagmi, the same source the signature reads", () => {
    // The form's gate and the signature must agree. The signature reads
    // getAccount(config).address; so must the gate, or a wallet that
    // passes one can fail the other.
    mockWagmiAddress = "0xaaaa000000000000000000000000000000000002";
    const { result } = render();
    expect(result.current.wallet).toBe(
      "0xaaaa000000000000000000000000000000000002"
    );
  });

  it("stops with other-wallet when the connected wallet is not one of the identity's", () => {
    mockWagmiAddress = "0xbbbb000000000000000000000000000000000009";
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("other-wallet");
    expect(result.current.identity).toBe(mockConnected);
  });

  it("stops with no-wallet while the profile is still being fetched", () => {
    mockFetching = true;
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("loading");
  });

  it("stops with proxy while a profile proxy is active", () => {
    mockActiveProxy = { id: "proxy-1" };
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("proxy");
  });

  it("stops with not-signed-in with no signed-in identity, whatever wallet is connected", () => {
    mockConnected = null;
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("not-signed-in");
    expect(result.current.identity).toBeNull();
  });

  it("stops with no-wallet when wagmi holds no account", () => {
    mockWagmiAddress = undefined;
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("no-wallet");
  });

  it("stops with no-wallet when there is no wagmi config at all", () => {
    mockConfigPresent = false;
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("no-wallet");
  });

  it("stops with chain-off when the chain identity feature is off", () => {
    setTestPublicEnv({ NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "false" });
    const { result } = render();
    expect(result.current.wallet).toBeNull();
    expect(result.current.stop).toBe("chain-off");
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
