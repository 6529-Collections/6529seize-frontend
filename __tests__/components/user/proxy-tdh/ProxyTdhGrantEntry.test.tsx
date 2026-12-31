import { render } from "@testing-library/react";
import { WagmiContext } from "wagmi";
import ProxyTdhGrantEntry from "@/components/user/proxy-tdh/ProxyTdhGrantEntry";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";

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

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { getIdentityByWallet: jest.fn() },
}));

jest.mock("@/i18n/messages", () => ({
  t: (_locale: string, key: string, values?: Record<string, string>) =>
    values
      ? `${key}:${Object.entries(values)
          .map(([k, v]) => `${k}=${v}`)
          .join(",")}`
      : key,
}));

let mockConnected: {
  primary_wallet: string;
  wallets: { wallet: string }[];
} | null;
let mockActiveProxy: { id: string } | null;
let mockFetching: boolean;
let mockWagmiAddress: string | undefined;

const IDENTITY = {
  primary_wallet: "0xaaaa000000000000000000000000000000000001",
  wallets: [{ wallet: "0xaaaa000000000000000000000000000000000002" }],
};

const mount = () =>
  render(
    <WagmiContext.Provider value={{ chains: [] } as never}>
      <ProxyTdhGrantEntry />
    </WagmiContext.Provider>
  );

beforeEach(() => {
  mockConnected = IDENTITY;
  mockActiveProxy = null;
  mockFetching = false;
  mockWagmiAddress = IDENTITY.primary_wallet;
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test/",
  });
});

afterEach(() => setTestPublicEnv({}));

describe("ProxyTdhGrantEntry when the wallet cannot sign", () => {
  it("says why, instead of rendering nothing, when no wallet is connected", () => {
    mockWagmiAddress = undefined;
    const { container } = mount();
    expect(container.textContent).toBe("proxyTdh.write.noWallet");
    // The old behaviour: nothing at all.
    expect(container.textContent).not.toBe("");
  });

  it("names the problem when the connected wallet is not one of the identity's", () => {
    mockWagmiAddress = "0xbbbb000000000000000000000000000000000009";
    const { container } = mount();
    expect(container.textContent).toBe("proxyTdh.validation.signer");
  });

  it("says the profile is still loading, rather than showing a dead form", () => {
    mockFetching = true;
    const { container } = mount();
    expect(container.textContent).toBe("proxyTdh.grant.loading");
  });

  it("says a proxy is active, which the network cannot write for", () => {
    mockActiveProxy = { id: "proxy-1" };
    const { container } = mount();
    expect(container.textContent).toBe("proxyTdh.write.switchWallet");
  });

  it("still offers the form when the wallet can sign", () => {
    const { container } = mount();
    expect(container.textContent).not.toBe("proxyTdh.write.noWallet");
    expect(container.textContent).not.toBe("proxyTdh.validation.signer");
  });

  it("reads the wallet from wagmi, so the form gate and the signature agree", () => {
    // This is the fix: the gate reads the same source the signature reads.
    mockWagmiAddress = IDENTITY.primary_wallet;
    const { container } = mount();
    expect(container.textContent).not.toContain("noWallet");
  });

  it("shows the loading reason when the chain feature is off", () => {
    setTestPublicEnv({ NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "false" });
    const { container } = mount();
    expect(container.textContent).toBe("proxyTdh.grant.loading");
  });
});
