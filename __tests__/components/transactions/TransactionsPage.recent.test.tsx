// Made-up identities, wallets, handles and figures: test data only.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { Hex } from "viem";

import TransactionsPage from "@/components/transactions/TransactionsPage";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { OpRecord } from "@/lib/chain-transactions/opRecords";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";

/**
 * The Transactions page lists the transactions this browser sent. Each
 * line links to its record, so the identities a line names are plain
 * text inside that link, never links of their own.
 */

const ALICE: Hex = `0x${"a1".repeat(32)}`;
const BOB: Hex = `0x${"b2".repeat(32)}`;
const WALLET: Hex = `0x${"c3".repeat(20)}`;
const TX_ID: Hex = `0x${"7c".repeat(32)}`;

const mockRecords: OpRecord[] = [
  {
    txId: TX_ID,
    kind: "op",
    op: "RATING_SET",
    opType: 0x0701,
    opVersion: 1,
    from: WALLET,
    principal: ALICE,
    body: {
      matter: 1,
      targetKind: 1,
      target: BOB,
      category: `0x${"0e".repeat(32)}`,
      categoryName: "Art",
      value: "500",
      priorVersion: "0",
    },
    feeMost: "2250000000000000",
    signedAt: Date.UTC(2026, 11, 11, 11, 59),
    expiresAt: Date.UTC(2026, 11, 11, 12, 59),
  },
];

let mockWallet: Hex | null = WALLET;
let mockConnected: Hex | null = null;
let mockCurrency = NETWORK_FEE_ASSET;

jest.mock("@/components/transactions/useTxBase", () => {
  const { CHAIN_OPS } = jest.requireActual("@/tests/support/chainOps");
  const { opSchemasOf } = jest.requireActual(
    "@/lib/chain-transactions/opSchema"
  );
  return {
    ...jest.requireActual("@/components/transactions/useTxBase"),
    useTxBase: () => ({
      ready: true,
      open: true,
      wallet: mockWallet,
      connected: mockConnected,
      ops: {
        isSuccess: true,
        isError: false,
        data: {
          ruleVersion: 16,
          currencyAsset: mockCurrency,
          maxValidityMs: 3_600_000,
          names: new Set(["RATING_SET", "BALANCE_TRANSFER"]),
          schemas: opSchemasOf(CHAIN_OPS),
        },
      },
    }),
    useHeld: () => ({ data: null }),
    useTxRecords: () => [],
  };
});
jest.mock("@/components/transactions/useOpRecords", () => ({
  useOpRecords: () => mockRecords,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getIdentity: jest.fn(),
  },
}));

const byId = chainGateway.getIdentity as jest.Mock;
const byWallet = chainGateway.getIdentityByWallet as jest.Mock;

beforeEach(() => {
  mockWallet = WALLET;
  mockConnected = null;
  mockCurrency = NETWORK_FEE_ASSET;
  byWallet.mockReset().mockResolvedValue(null);
  byId
    .mockReset()
    .mockImplementation(async (id: string) =>
      id === ALICE
        ? { handle: "brightmoss" }
        : id === BOB
          ? { handle: "quietharbor" }
          : null
    );
});

it.each([
  [WALLET, null, NETWORK_FEE_ASSET, true],
  [WALLET, WALLET, NETWORK_FEE_ASSET, true],
  [WALLET, `0x${"ff".repeat(20)}`, NETWORK_FEE_ASSET, false],
  [null, null, NETWORK_FEE_ASSET, false],
  [WALLET, WALLET, ALICE, false],
] as const)(
  "checks the fee link for %s and %s in %s",
  (wallet, connected, asset, shown) => {
    mockWallet = wallet;
    mockConnected = connected;
    mockCurrency = asset;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <TransactionsPage />
      </QueryClientProvider>
    );
    const link = screen.queryByRole("link", {
      name: "Find the $fake6529 faucet",
    });
    const note = screen.queryByText(
      "To request a payment from someone else, use Ask for $fake6529."
    );
    if (shown) {
      expect(note).toBeVisible();
      expect(link).toHaveAttribute(
        "href",
        "/network/identity#chain-identity-fees"
      );
    } else {
      expect(link).toBeNull();
      expect(note).toBeNull();
    }
  }
);

it("names who asked in a sent transaction's line, with no link inside its link", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const { container } = render(
    <QueryClientProvider client={client}>
      <TransactionsPage />
    </QueryClientProvider>
  );

  const recent = (
    await screen.findByRole("heading", {
      name: "Transactions sent from this browser",
    })
  ).closest("section") as HTMLElement;
  const line = await within(recent).findByRole("link", {
    name: "Rating: @brightmoss asked to rate @quietharbor 500 REP for Art.",
  });
  expect(line).toHaveAttribute("href", `/transactions/${TX_ID}`);
  expect(within(line).queryAllByRole("link")).toEqual([]);
  expect(container.querySelectorAll("a a")).toHaveLength(0);
});
