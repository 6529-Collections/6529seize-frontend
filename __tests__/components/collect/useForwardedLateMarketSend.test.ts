import { renderHook, waitFor } from "@testing-library/react";
import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import { recordReleasedForwardedSend } from "@/components/collect/market-forwarded-send";
import { useForwardedLateMarketSend } from "@/components/collect/useForwardedLateMarketSend";
import { DESKTOP_LATE_TRANSACTION_EVENT } from "@/services/desktop/desktopBrowserWallet";
import { DESKTOP_LATE_TRANSACTIONS_KEY } from "@/lib/desktop/wallet-market/late";

const HASH = `0x${"cd".repeat(32)}`;
const mockAttempt = jest.fn();
const mockVerify = jest.fn();

jest.mock("wagmi", () => ({
  usePublicClient: () => ({ uid: "client" }),
}));
jest.mock("@/components/collect/market-send-recovery", () => ({
  marketOperationSendAttempt: (...args: unknown[]) => mockAttempt(...args),
  verifyRecoveredMarketTransaction: (...args: unknown[]) => mockVerify(...args),
}));

const operation = {
  id: "operation-1",
  wallet: "0x1111111111111111111111111111111111111111",
} as ApiMarketOperation;
const attempt = {
  id: "attempt-1",
  purpose: "TRANSACTION",
  digest: "a".repeat(64),
  snapshotBlock: 100,
  walletRequested: true,
  expectedRevision: "r1",
} as const;

function late(hash = HASH) {
  localStorage.setItem(
    DESKTOP_LATE_TRANSACTIONS_KEY,
    JSON.stringify([{ hash, chainId: 1, at: Date.now() }])
  );
  globalThis.dispatchEvent(
    new CustomEvent(DESKTOP_LATE_TRANSACTION_EVENT, {
      detail: { hash, chainId: 1 },
    })
  );
}

describe("useForwardedLateMarketSend", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  it("reconciles a late transaction that is this operation's open send", async () => {
    mockAttempt.mockReturnValue(attempt);
    mockVerify.mockResolvedValue(HASH);
    const recover = jest.fn(async () => undefined);
    renderHook(() => useForwardedLateMarketSend(operation, recover));
    late();
    await waitFor(() => expect(recover).toHaveBeenCalledWith(operation, HASH));
  });

  it("blocks a trade released on an answer when its late transaction arrives", async () => {
    mockAttempt.mockReturnValue(undefined);
    mockVerify.mockResolvedValue(HASH);
    recordReleasedForwardedSend({
      operationId: operation.id,
      wallet: operation.wallet,
      orderHash: null,
      attempt,
      releasedAt: Date.now(),
    });
    const recover = jest.fn(async () => undefined);
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(operation, recover)
    );
    late();
    await waitFor(() => expect(result.current.blockedHash).toBe(HASH));
  });

  it("blocks a new buy of the same listing too", async () => {
    mockAttempt.mockReturnValue(undefined);
    mockVerify.mockResolvedValue(HASH);
    recordReleasedForwardedSend({
      operationId: "an-earlier-operation",
      wallet: operation.wallet,
      orderHash: "0xorder",
      attempt,
      releasedAt: Date.now(),
    });
    late();
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(null, jest.fn(), "0xorder")
    );
    await waitFor(() => expect(result.current.blockedHash).toBe(HASH));
  });

  it("uses the event's own report before it is kept in storage", async () => {
    mockAttempt.mockReturnValue(attempt);
    mockVerify.mockResolvedValue(HASH);
    const recover = jest.fn(async () => undefined);
    renderHook(() => useForwardedLateMarketSend(operation, recover));
    globalThis.dispatchEvent(
      new CustomEvent(DESKTOP_LATE_TRANSACTION_EVENT, {
        detail: { hash: HASH, chainId: 1 },
      })
    );
    await waitFor(() => expect(recover).toHaveBeenCalledWith(operation, HASH));
  });

  it("keeps a late transaction the read node cannot see yet as unmatched", async () => {
    mockAttempt.mockReturnValue(attempt);
    mockVerify.mockRejectedValue(new Error("TransactionNotFoundError"));
    const recover = jest.fn(async () => undefined);
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(operation, recover)
    );
    late();
    await waitFor(() => expect(result.current.unmatched).toBe(true));
    expect(recover).not.toHaveBeenCalled();
  });

  it("ignores another wallet's transaction", async () => {
    mockAttempt.mockReturnValue(attempt);
    mockVerify.mockRejectedValue(new Error("MARKET_REVIEW_MISMATCH"));
    const recover = jest.fn(async () => undefined);
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(operation, recover)
    );
    late();
    await waitFor(() => expect(mockVerify).toHaveBeenCalled());
    expect(recover).not.toHaveBeenCalled();
    expect(result.current.blockedHash).toBeNull();
    expect(result.current.unmatched).toBe(false);
  });
});
