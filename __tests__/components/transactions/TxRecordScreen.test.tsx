import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import type { Hex } from "viem";

import { txKey } from "@/components/transactions/useTxBase";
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

function renderRecord(cached?: ChainTxRead) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  if (cached !== undefined) {
    client.setQueryData(txKey("tx", TX_ID), cached);
  }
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

  it("reports the answering node’s missing transaction", async () => {
    readTx.mockResolvedValue({ tx: null, heights: HEIGHTS });
    renderRecord();

    expect(
      await screen.findByText(
        "This node did not find the transaction. Check the ID or refresh the page later."
      )
    ).toBeInTheDocument();
    expect(document.querySelector("[data-steps]")).toBeNull();
  });
});

describe("following a shared link across a change of block", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const advance = async (ms: number) => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  };
  const included = {
    ...finalTransfer,
    tx: { ...finalTransfer.tx, status: "in_block", final: false },
  };

  it("withdraws stale facts on a failed read, then follows the same id", async () => {
    const next = {
      ...included.tx,
      height: 59_001,
      block: `0x${"0c".repeat(32)}`,
    };
    readTx
      .mockResolvedValueOnce(included)
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({ tx: null, heights: HEIGHTS })
      .mockResolvedValueOnce({ tx: { status: "pending" }, heights: HEIGHTS })
      .mockResolvedValueOnce({ ...included, tx: next })
      .mockResolvedValue({
        ...finalTransfer,
        tx: { ...next, status: "final", final: true },
      });
    renderRecord();
    await advance(20);
    expect(screen.getByText("59,000")).toBeInTheDocument();
    await advance(5_000);
    expect(screen.getByText(/didn't answer/)).toBeInTheDocument();
    expect(screen.queryByText("59,000")).toBeNull();
    expect(document.querySelector("[data-steps]")).toBeNull();
    await advance(5_000);
    expect(screen.getByText(/node did not find/)).toBeInTheDocument();
    await advance(5_000);
    expect(document.querySelector('[data-steps="waiting"]')).toBeInTheDocument();
    await advance(5_000);
    expect(screen.getByText("59,001")).toBeInTheDocument();
    expect(document.querySelector('[data-steps="in_block"]')).toBeInTheDocument();
    await advance(5_000);
    expect(screen.getByText("It's final.")).toBeInTheDocument();
    await advance(15_000);
    expect(readTx).toHaveBeenCalledTimes(6);
  });

  it("replaces a fee when another block takes the same height", async () => {
    readTx.mockResolvedValueOnce(included).mockResolvedValue({
      ...included,
      tx: {
        ...included.tx,
        block: `0x${"0c".repeat(32)}`,
        result: { ...finalTransfer.tx?.result, feePaid: "800000000000000" },
      },
    });
    renderRecord();
    await advance(20);
    expect(screen.getByText("0.0006 $fake6529")).toBeInTheDocument();
    await advance(5_000);
    expect(screen.queryByText("0.0006 $fake6529")).toBeNull();
    expect(screen.getByText("0.0008 $fake6529")).toBeInTheDocument();
    expect(screen.getByText("59,000")).toBeInTheDocument();
    expect(document.querySelector('[data-steps="in_block"]')).toBeInTheDocument();
    expect(screen.queryByText("It's final.")).toBeNull();
  });

  it("finds a new block after more than a minute away", async () => {
    readTx.mockResolvedValueOnce(included);
    for (let i = 0; i < 13; i += 1) {
      readTx.mockResolvedValueOnce({ tx: null, heights: HEIGHTS });
    }
    const moved = {
      ...included.tx,
      height: 59_002,
      block: `0x${"0d".repeat(32)}`,
    };
    readTx
      .mockResolvedValueOnce({ ...included, tx: moved })
      .mockResolvedValue({
        ...included,
        tx: { ...moved, status: "final", final: true },
      });
    renderRecord();
    await advance(70_000);
    expect(document.querySelector('[data-steps="in_block"]')).toBeNull();
    expect(readTx).toHaveBeenCalledTimes(14);
    expect(screen.queryByText("59,000")).toBeNull();
    await advance(10_100);
    expect(screen.getByText("59,002")).toBeInTheDocument();
    expect(document.querySelector('[data-steps="in_block"]')).toBeInTheDocument();
    await advance(5_000);
    expect(screen.getByText("It's final.")).toBeInTheDocument();
  });

  it("keeps following an unconfirmed refusal until it moves", async () => {
    readTx
      .mockResolvedValueOnce({
        ...included,
        tx: {
          ...included.tx,
          status: "failed",
          result: { ...finalTransfer.tx?.result, code: "0x2901", name: "REFUSED" },
        },
      })
      .mockResolvedValueOnce(included)
      .mockResolvedValue(finalTransfer);
    renderRecord();
    await advance(20);
    expect(document.querySelector('[data-steps="failed"]')).toBeInTheDocument();
    await advance(5_000);
    expect(document.querySelector('[data-steps="in_block"]')).toBeInTheDocument();
    await advance(5_000);
    expect(screen.getByText("It's final.")).toBeInTheDocument();
  });

  it("waits for a fresh answer before showing cached inclusion", async () => {
    readTx.mockRejectedValueOnce(new Error("unavailable")).mockResolvedValue(finalTransfer);
    renderRecord(included as ChainTxRead);
    expect(screen.queryByText("59,000")).toBeNull();
    await advance(20);
    expect(screen.getByText(/didn't answer/)).toBeInTheDocument();
    expect(screen.queryByText("59,000")).toBeNull();
    await advance(5_000);
    expect(screen.getByText("It's final.")).toBeInTheDocument();
  });

  it("rejects a stale response for a different id and asks again", async () => {
    readTx
      .mockResolvedValueOnce({
        ...finalTransfer,
        tx: { ...finalTransfer.tx, txId: `0x${"11".repeat(32)}` },
      })
      .mockResolvedValue({
        ...finalTransfer,
        tx: { ...finalTransfer.tx, txId: TX_ID },
      });
    renderRecord();
    await advance(20);
    expect(screen.getByText(/didn't answer/)).toBeInTheDocument();
    expect(screen.queryByText("59,000")).toBeNull();
    expect(screen.queryByText("It's final.")).toBeNull();
    await advance(5_000);
    expect(screen.getByText("It's final.")).toBeInTheDocument();
  });

  it("bounds repeated misses on an unknown id", async () => {
    readTx.mockResolvedValue({ tx: null, heights: HEIGHTS });
    renderRecord();
    await advance(4_999);
    expect(readTx).toHaveBeenCalledTimes(1);
    await advance(90_000);
    expect(readTx).toHaveBeenCalledTimes(13);
    await advance(60_000);
    expect(readTx).toHaveBeenCalledTimes(13);
    expect(screen.getByText(/node did not find/)).toBeInTheDocument();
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
