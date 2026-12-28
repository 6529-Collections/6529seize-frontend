import { render, screen } from "@testing-library/react";
import BrowserWalletNetworkView from "@/components/desktop/BrowserWalletNetworkView";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";

jest.mock("@/components/desktop/useNetworkNames", () => ({
  hasNameableIds: () => false,
  isWaveTarget: () => false,
  useNetworkNames: () => ({
    names: {
      identity: null,
      target: null,
      decision: null,
      entry: null,
      recipient: null,
      wave: null,
    },
    settled: true,
  }),
}));

function showGrant(ops: number[], locale: "en-US" | "de-DE") {
  render(
    <BrowserWalletNetworkView
      locale={locale}
      network={{
        operation: "CapabilityGrant",
        title: "CapabilityGrant",
        summary: { key: "example" },
        principal: "0x11",
        expiresAtMs: 1_800_000_000_000n,
        maxFee: 1n,
        grant: {
          ops,
          expiresAtMs: 1_800_086_400_000n,
          repBudget: 9_007_199_254_740_993n,
          nicBudget: 42_000n,
          feeBudget: 900_000_000_000_000_000n,
          feeAsset: NETWORK_FEE_ASSET,
        },
        recipient: null,
        joining: null,
        delegation: null,
        wave: null,
        decisionAdmin: null,
        proxyTdh: null,
      }}
      details={[]}
      feeCurrency="same"
      onRetryFeeCurrency={jest.fn()}
      recipient="same"
      onRetryRecipient={jest.fn()}
      joinConfirmed={false}
      onJoinConfirmedChange={jest.fn()}
      wavePolicy={{ state: "none", changes: [] }}
      onRetryWavePolicy={jest.fn()}
      waitingChange={{ state: "none", change: null }}
      onRetryWaitingChange={jest.fn()}
      decisionAdmin={{ state: "none", check: null }}
      onRetryDecisionAdmin={jest.fn()}
    />
  );
}

describe("rating budgets in the grant notice", () => {
  it("shows exact, distinct budgets beside the fee before opening details", () => {
    showGrant([0x0102, 0x0701], "en-US");
    const budgets = screen.getByText(
      "This key has separate rating budgets of up to 9,007,199,254,740,993 REP and 42,000 NIC."
    );
    expect(budgets).toBeVisible();
    expect(budgets.closest("details")).toBeNull();
    expect(budgets.parentElement).toHaveTextContent(
      /spend up to 0.9 \$fake6529/
    );
  });

  it("labels the limits as inactive when the key cannot rate", () => {
    showGrant([0x0102], "en-US");
    expect(
      screen.getByText(
        "This grant lists budgets of 9,007,199,254,740,993 REP and 42,000 NIC. The key cannot sign ratings."
      )
    ).toBeVisible();
  });

  it("uses the reader's grouping separators for both numbers", () => {
    showGrant([0x0701], "de-DE");
    expect(screen.getByText(/9\.007\.199\.254\.740\.993/)).toHaveTextContent(
      "42.000"
    );
  });
});
