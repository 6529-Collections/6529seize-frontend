import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { Hex } from "viem";

import TxRecordScreen from "@/components/transactions/TxRecordScreen";
import { chainGateway, type ChainTxRead } from "@/lib/chain-identity/gateway";
import type { TxRecord } from "@/lib/chain-transactions/status";

/**
 * A transaction's record reads whole from the chain alone (GET /v1/tx/{id}):
 * opened by its link in a browser that never signed it, it shows the kind,
 * the state, the block, final and the fee paid. What was signed shows only
 * where this browser kept it, after the chain's part.
 */

let mockRecords: readonly TxRecord[] | null = [];

jest.mock("@/components/transactions/useTxBase", () => ({
  ...jest.requireActual("@/components/transactions/useTxBase"),
  useTxBase: () => ({ open: true, ops: { data: undefined } }),
  useTxRecords: () => mockRecords,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/device-signing/useMinuteClock", () => ({
  useMinuteClock: () => Date.UTC(2026, 11, 11, 12, 0),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { readTx: jest.fn(), getIdentityByWallet: jest.fn() },
}));

const readTx = chainGateway.readTx as jest.Mock;
const byWallet = chainGateway.getIdentityByWallet as jest.Mock;

const TX_ID: Hex = `0x${"7c".repeat(32)}`;
const SENDER: Hex = `0x${"a1".repeat(20)}`;
const RECIPIENT: Hex = `0x${"b2".repeat(20)}`;
const HEIGHTS = {
  headHeight: 59_010,
  finalizedHeight: 59_005,
  finalizedTime: null,
};

/** The gateway's answer for a final transfer, with the fields its read adds. */
const finalTransfer = {
  tx: {
    status: "final",
    final: true,
    height: 59_000,
    block: `0x${"0b".repeat(32)}`,
    opType: 0x0901,
    result: {
      code: "0x0000",
      name: "OK",
      detail: 0,
      feePaid: "600000000000000",
      ruUsed: 60_000,
    },
  },
  heights: HEIGHTS,
} as unknown as ChainTxRead;

function renderRecord() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TxRecordScreen txId={TX_ID} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  mockRecords = [];
  readTx.mockReset();
  byWallet.mockReset().mockResolvedValue(null);
});

describe("a record with nothing stored in this browser", () => {
  it("reads whole from the chain: kind, state, block, final and fee paid", async () => {
    readTx.mockResolvedValue(finalTransfer);
    renderRecord();

    const chain = await screen.findByText("It's final.");
    const part = chain.closest("[data-chain]");
    expect(part).not.toBeNull();
    const facts = within(part as HTMLElement);
    expect(facts.getByText("A transfer of $fake6529")).toBeInTheDocument();
    expect(facts.getByText("59,000")).toBeInTheDocument();
    expect(facts.getByText("0.0006 $fake6529")).toBeInTheDocument();
    expect(facts.getByText(TX_ID)).toBeInTheDocument();
    expect(document.querySelector('[data-steps="final"]')).toBeInTheDocument();
    expect(readTx).toHaveBeenCalledWith(TX_ID, expect.anything());
    // Final already: no "final in about 10 minutes" under it.
    expect(screen.queryByText(/can't be undone/)).not.toBeInTheDocument();
  });

  it("says once where the amount and recipient show, and nothing signed", async () => {
    readTx.mockResolvedValue(finalTransfer);
    renderRecord();

    await screen.findByText("It's final.");
    expect(
      screen.getByText(
        "The amount and recipient show in the browser that signed it."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText("What you signed in this browser")
    ).not.toBeInTheDocument();
  });

  it("says a transfer in a block can't be undone and is final in about 10 minutes", async () => {
    readTx.mockResolvedValue({
      ...finalTransfer,
      tx: { ...finalTransfer.tx, status: "in_block", final: false },
    });
    renderRecord();

    expect(
      await screen.findByText(
        "A transfer can't be undone, and it's final in about 10 minutes."
      )
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-steps="in_block"]')
    ).toBeInTheDocument();
  });

  it("says the chain has no such transaction where the read finds none", async () => {
    readTx.mockResolvedValue({ tx: null, heights: HEIGHTS });
    renderRecord();

    expect(
      await screen.findByText(
        "The 6529 Network has no transaction with this id."
      )
    ).toBeInTheDocument();
    expect(document.querySelector("[data-steps]")).toBeNull();
  });
});

describe("a record this browser signed", () => {
  it("puts the chain's part first and what was signed after it", async () => {
    mockRecords = [
      {
        txId: TX_ID,
        kind: "send",
        from: SENDER,
        to: RECIPIENT,
        amount: "12000000000000000000",
        heldUntil: null,
        feeMost: "1350000000000000",
        sponsor: null,
        signedAt: Date.UTC(2026, 11, 11, 11, 59),
        expiresAt: Date.UTC(2026, 11, 11, 12, 59),
      },
    ];
    readTx.mockResolvedValue(finalTransfer);
    byWallet.mockImplementation(async (wallet: string) =>
      wallet === RECIPIENT ? { handle: "quietharbor" } : null
    );
    renderRecord();

    const final = await screen.findByText("It's final.");
    const chain = final.closest("[data-chain]");
    const signed = screen
      .getByText("What you signed in this browser")
      .closest("[data-signed]");
    expect(chain).not.toBeNull();
    expect(signed).not.toBeNull();
    expect(
      (chain as Node).compareDocumentPosition(signed as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const facts = within(signed as HTMLElement);
    expect(facts.getByText("12 $fake6529")).toBeInTheDocument();
    expect(facts.getByText(RECIPIENT)).toBeInTheDocument();
    // The recipient's handle is the chain's, read by wallet, not stored.
    expect(await facts.findByText(/\(@quietharbor\)/)).toBeInTheDocument();
    expect(byWallet).toHaveBeenCalledWith(RECIPIENT, expect.anything());
    expect(
      screen.queryByText(
        "The amount and recipient show in the browser that signed it."
      )
    ).not.toBeInTheDocument();
  });
});
