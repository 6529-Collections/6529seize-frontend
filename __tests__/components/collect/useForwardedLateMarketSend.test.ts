import { renderHook } from "@testing-library/react";
import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import { useForwardedLateMarketSend } from "@/components/collect/useForwardedLateMarketSend";
import { DESKTOP_LATE_TRANSACTION_EVENT } from "@/services/desktop/desktopBrowserWallet";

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

const operation = { id: "operation-1" } as ApiMarketOperation;

function late(detail: unknown) {
  globalThis.dispatchEvent(
    new CustomEvent(DESKTOP_LATE_TRANSACTION_EVENT, { detail })
  );
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("useForwardedLateMarketSend", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reconciles a late transaction that is this operation's open send", async () => {
    mockAttempt.mockReturnValue({ id: "attempt-1" });
    mockVerify.mockResolvedValue(HASH);
    const recover = jest.fn(async () => undefined);
    renderHook(() => useForwardedLateMarketSend(operation, recover));
    late({ hash: HASH, chainId: 1 });
    await settle();
    expect(mockVerify).toHaveBeenCalled();
    expect(recover).toHaveBeenCalledWith(operation, HASH);
  });

  it("ignores another transaction, another chain and an operation with no open send", async () => {
    const recover = jest.fn(async () => undefined);
    renderHook(() => useForwardedLateMarketSend(operation, recover));
    mockAttempt.mockReturnValue({ id: "attempt-1" });
    mockVerify.mockRejectedValue(new Error("MARKET_REVIEW_MISMATCH"));
    late({ hash: HASH, chainId: 1 });
    late({ hash: HASH, chainId: 11155111 });
    mockAttempt.mockReturnValue(undefined);
    late({ hash: HASH, chainId: 1 });
    late("not an event");
    await settle();
    expect(recover).not.toHaveBeenCalled();
  });
});
