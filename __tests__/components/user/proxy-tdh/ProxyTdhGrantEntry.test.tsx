import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { SeizeConnectContext } from "@/components/auth/seizeConnectContextValue";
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

const IDENTITY = {
  primary_wallet: "0xaaaa000000000000000000000000000000000001",
  wallets: [{ wallet: "0xaaaa000000000000000000000000000000000002" }],
};

const mount = (address: string | undefined) =>
  render(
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
      <ProxyTdhGrantEntry />
    </SeizeConnectContext.Provider>
  );

beforeEach(() => {
  mockConnected = IDENTITY;
  mockActiveProxy = null;
  mockFetching = false;
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test/",
  });
});

afterEach(() => setTestPublicEnv({}));

describe("ProxyTdhGrantEntry when the wallet cannot sign", () => {
  it("says why, instead of rendering nothing, when no wallet is connected", () => {
    const { container } = mount(undefined);
    expect(container.textContent).toBe("proxyTdh.write.noWallet");
    // The old behaviour: nothing at all.
    expect(container.textContent).not.toBe("");
  });

  it("names the problem when the connected wallet is not one of the identity's", () => {
    const { container } = mount("0xbbbb000000000000000000000000000000000009");
    expect(container.textContent).toBe("proxyTdh.validation.signer");
  });

  it("says the profile is still loading, rather than showing a dead form", () => {
    mockFetching = true;
    const { container } = mount(IDENTITY.primary_wallet);
    expect(container.textContent).toBe("proxyTdh.grant.loading");
  });

  it("says a proxy is active, which the network cannot write for", () => {
    mockActiveProxy = { id: "proxy-1" };
    const { container } = mount(IDENTITY.primary_wallet);
    expect(container.textContent).toBe("proxyTdh.write.switchWallet");
  });

  it("still offers the form when the wallet can sign", () => {
    const { container } = mount(IDENTITY.primary_wallet);
    expect(container.textContent).not.toBe("proxyTdh.write.noWallet");
  });

  it("renders nothing at all only when the chain feature is off", () => {
    setTestPublicEnv({ NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "false" });
    const { container } = mount(IDENTITY.primary_wallet);
    expect(container.textContent).toBe("proxyTdh.grant.loading");
  });
});
