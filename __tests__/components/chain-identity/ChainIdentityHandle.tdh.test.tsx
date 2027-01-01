import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import ChainIdentityHandle from "@/components/chain-identity/ChainIdentityHandle";
import type { ChainHandleClaim } from "@/lib/chain-identity/gateway";

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  useChainRuleVersion: () => 20,
}));

jest.mock("@/components/chain-identity/useChainAction", () => ({
  useChainAction: () => ({
    busy: false,
    state: { kind: "idle" },
    prepare: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn(),
  }),
}));

const WALLET = "0x00000000000000000000000000000000000000aa" as Hex;
const PRINCIPAL = ("0x" + "11".repeat(32)) as Hex;
const CONFIG = {} as Config;

const LOW_TDH_CLAIM: ChainHandleClaim = {
  eligible: false,
  seasonedTdh: "0",
  minTdh: "1000",
  nextClaimAt: null,
  shortNamesOpen: false,
  reason: "tdh",
};

function renderWithTdh(totalTdh?: string | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ChainIdentityHandle
        wallet={WALLET}
        config={CONFIG}
        principalId={PRINCIPAL}
        currentHandle={null}
        claim={LOW_TDH_CLAIM}
        totalTdh={totalTdh}
        onChanged={jest.fn()}
      />
    </QueryClientProvider>
  );
}

describe("ChainIdentityHandle 30-day TDH seasoning message (#5777)", () => {
  it("explains the 30-day wallet seasoning rule when total TDH exceeds seasoned TDH", () => {
    renderWithTdh("1000");
    expect(
      screen.getByText(
        "Handles need 1,000 TDH from wallets that have been in your identity for 30 days. Your identity has 0."
      )
    ).toBeInTheDocument();
  });

  it("keeps the standard known-TDH copy when total TDH does not exceed seasoned TDH", () => {
    renderWithTdh("0");
    expect(
      screen.getByText(
        "Your wallets have 0 of the 1,000 TDH that count toward a handle."
      )
    ).toBeInTheDocument();
  });
});
