import { act, renderHook, waitFor } from "@testing-library/react";
import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import { recordReleasedForwardedSend } from "@/components/collect/market-forwarded-send";
import {
  __resetForwardedLateMatchesForTests,
  forwardedLateSendReason,
  LATE_RECHECK_MS,
  useForwardedLateMarketSend,
} from "@/components/collect/useForwardedLateMarketSend";
import {
  DESKTOP_LATE_TRANSACTION_EVENT,
  DESKTOP_LATE_TRANSACTIONS_KEY,
} from "@/lib/desktop/wallet-market/late";

const HASH = `0x${"cd".repeat(32)}`;
const ASSET = "1:0x33fd426905f149f8376e227d0c9d3340aad17af1:7";
const mockAttempt = jest.fn();
const mockVerify = jest.fn();

// wagmi returns the same client for a chain on every render; a new object
// each render would re-run the hook's check after every state update.
jest.mock("wagmi", () => {
  const client = { uid: "client" };
  return { usePublicClient: () => client };
});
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

function released(fields: {
  operationId: string;
  orderHash?: string | null;
  boughtAsset?: string | null;
}) {
  recordReleasedForwardedSend({
    wallet: operation.wallet,
    orderHash: null,
    attempt,
    releasedAt: Date.now(),
    ...fields,
  });
}

describe("useForwardedLateMarketSend", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    __resetForwardedLateMatchesForTests();
  });

  afterEach(() => {
    jest.useRealTimers();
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
    released({ operationId: operation.id });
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
    released({ operationId: "an-earlier-operation", orderHash: "0xorder" });
    late();
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(null, jest.fn(), {
        orderHash: "0xorder",
        buy: null,
      })
    );
    await waitFor(() => expect(result.current.blockedHash).toBe(HASH));
  });

  it("blocks buying the same item from another listing with the same wallet", async () => {
    mockAttempt.mockReturnValue(undefined);
    mockVerify.mockResolvedValue(HASH);
    released({
      operationId: "an-earlier-operation",
      orderHash: "0xfirst-listing",
      boughtAsset: ASSET,
    });
    late();
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(null, jest.fn(), {
        orderHash: "0xsecond-listing",
        buy: { assetKey: ASSET, wallet: operation.wallet.toUpperCase() },
      })
    );
    await waitFor(() => expect(result.current.blockedHash).toBe(HASH));
  });

  it("does not block the same item for another wallet", async () => {
    mockAttempt.mockReturnValue(undefined);
    mockVerify.mockResolvedValue(HASH);
    released({ operationId: "an-earlier-operation", boughtAsset: ASSET });
    late();
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(null, jest.fn(), {
        orderHash: null,
        buy: {
          assetKey: ASSET,
          wallet: "0x3333333333333333333333333333333333333333",
        },
      })
    );
    await waitFor(() => expect(result.current.unmatched).toBe(false));
    expect(mockVerify).not.toHaveBeenCalled();
    expect(result.current.blockedHash).toBeNull();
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

  it("blocks while a late report cannot be matched yet and checks it again", async () => {
    jest.useFakeTimers();
    mockAttempt.mockReturnValue(attempt);
    mockVerify
      .mockRejectedValueOnce(new Error("TransactionNotFoundError"))
      .mockResolvedValue(HASH);
    const recover = jest.fn(async () => undefined);
    late();
    const { result } = renderHook(() =>
      useForwardedLateMarketSend(operation, recover)
    );
    await waitFor(() => expect(result.current.unmatched).toBe(true));
    expect(recover).not.toHaveBeenCalled();
    expect(forwardedLateSendReason("en-US", result.current)).toMatch(
      /does not show yet/
    );
    await act(async () => {
      jest.advanceTimersByTime(LATE_RECHECK_MS);
    });
    await waitFor(() => expect(recover).toHaveBeenCalledWith(operation, HASH));
    await waitFor(() => expect(result.current.unmatched).toBe(false));
  });

  it("asks the read node once per late hash and send", async () => {
    mockAttempt.mockReturnValue(attempt);
    mockVerify.mockRejectedValue(new Error("MARKET_REVIEW_MISMATCH"));
    late();
    const first = renderHook(() =>
      useForwardedLateMarketSend(operation, jest.fn())
    );
    await waitFor(() => expect(mockVerify).toHaveBeenCalledTimes(1));
    first.unmount();
    const second = renderHook(() =>
      useForwardedLateMarketSend(operation, jest.fn())
    );
    await waitFor(() => expect(second.result.current.unmatched).toBe(false));
    expect(mockVerify).toHaveBeenCalledTimes(1);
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
    expect(forwardedLateSendReason("en-US", result.current)).toBeUndefined();
  });
});
