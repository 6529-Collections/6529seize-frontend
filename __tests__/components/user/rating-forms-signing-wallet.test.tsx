import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "@/components/auth/Auth";
import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import UserPageIdentityHeaderCICRate from "@/components/user/identity/header/cic-rate/UserPageIdentityHeaderCICRate";
import UserPageRepNewRepSearch from "@/components/user/rep/new-rep/UserPageRepNewRepSearch";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { DEFAULT_LOCALE } from "@/i18n/locales";

jest.unmock("react-use");
jest.mock("@/components/auth/useConnectedWallet", () => ({
  useConnectedWallet: jest.fn(),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: "0x1" }),
}));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  ...jest.requireActual("@/hooks/useIdentityMovePhase"),
  useChainIdentityActive: () => true,
}));
jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersionQuery: () => null,
}));
jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: () => null,
}));
jest.mock("@/hooks/useRepAllocation", () => ({
  useRepAllocation: () => ({
    repState: null,
    ratingStats: [],
    heroAvailableRep: 2815,
    proxyAvailableCredit: null,
    minMaxValues: { min: -2815, max: 2815 },
    isError: false,
    isFetching: false,
    retry: jest.fn(),
  }),
}));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn().mockResolvedValue([]),
}));

const HOT = "0xbf6c000000000000000000000000000000002be0";
const SAFE = "0xdd19000000000000000000000000000000c0c045";
const target = { query: "bob", handle: "bob" } as ApiIdentity;
const forms = [
  ["Grant Rep", <UserPageRepNewRepSearch overview={null} profile={target} />],
  [
    "Rate NIC",
    <UserPageIdentityHeaderCICRate
      profile={target}
      isTooltip={false}
      locale={DEFAULT_LOCALE}
    />,
  ],
] as const;

describe.each(forms)("%s form", (_name, form) => {
  const open = (wallet: `0x${string}`) => {
    jest
      .mocked(useConnectedWallet)
      .mockReturnValue({ wallet, isPending: false });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider
          value={
            {
              connectedProfile: {
                handle: "maxand98",
                primary_wallet: HOT,
                wallets: [],
              },
              fetchingProfile: false,
              activeProfileProxy: null,
              requestAuth: jest.fn(),
              setToast: jest.fn(),
            } as unknown as React.ContextType<typeof AuthContext>
          }
        >
          {form}
        </AuthContext.Provider>
      </QueryClientProvider>
    );
  };

  it("shows the connected wallet", () => {
    open(HOT);
    expect(screen.getByText("Connected wallet:")).toHaveTextContent(
      /^Connected wallet: 0xbf6c/i
    );
    expect(screen.queryByText(/isn't one of/)).not.toBeInTheDocument();
  });

  it("warns about another profile's wallet before anything is filled in", () => {
    open(SAFE);
    const warning = screen.getByText(/isn't one of/);
    expect(warning).toBeVisible();
    expect(warning).toHaveTextContent(/isn't one of maxand98's wallets/);
  });
});
