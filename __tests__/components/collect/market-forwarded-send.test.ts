import type { PublicClient } from "viem";
import {
  clearForwardedSend,
  forwardedSendWasQuiet,
  marketWalletRequest,
  readForwardedSend,
  readKeptLateTransactions,
  readReleasedForwardedSends,
  recordForwardedSend,
  recordReleasedForwardedSend,
} from "@/components/collect/market-forwarded-send";
import {
  DESKTOP_LATE_TRANSACTIONS_KEY,
  keepLateTransaction,
} from "@/lib/desktop/wallet-market/late";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const ATTEMPT = "5d3c2f0e-7a4b-4c1d-9e2f-0a1b2c3d4e5f";

type CountClient = Pick<PublicClient, "getTransactionCount">;

const attempt = {
  id: "attempt-1",
  purpose: "TRANSACTION",
  digest: "a".repeat(64),
  snapshotBlock: 100,
  walletRequested: true,
  expectedRevision: "r1",
} as const;

/** Runs `write` as another window: its own sessionStorage, the same localStorage. */
function inAnotherWindow(write: () => void): void {
  const ours = Array.from({ length: sessionStorage.length }, (_, index) => {
    const key = sessionStorage.key(index) ?? "";
    return [key, sessionStorage.getItem(key) ?? ""] as const;
  });
  sessionStorage.clear();
  write();
  sessionStorage.clear();
  for (const [key, value] of ours) sessionStorage.setItem(key, value);
}

function client(latest: number, pending: number): CountClient {
  return {
    getTransactionCount: jest.fn(async ({ blockTag }: { blockTag?: string }) =>
      blockTag === "pending" ? pending : latest
    ),
  } as unknown as CountClient;
}

describe("forwarded market sends", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("sends no gas or fee fields through forwarding, and the reviewed ones otherwise", () => {
    const request = { to: "0x01", value: 1n, data: "0x" };
    const fees = { gas: 21_000n, maxFeePerGas: 2n, maxPriorityFeePerGas: 1n };
    expect(marketWalletRequest(request, fees, true)).toEqual(request);
    expect(marketWalletRequest(request, fees, false)).toEqual({
      ...request,
      ...fees,
    });
  });

  it("keeps the record per send attempt", () => {
    expect(readForwardedSend(ATTEMPT)).toBeNull();
    recordForwardedSend(ATTEMPT, { nonce: 7, startedAt: 1000 });
    expect(readForwardedSend(ATTEMPT)).toEqual({ nonce: 7, startedAt: 1000 });
    clearForwardedSend(ATTEMPT);
    expect(readForwardedSend(ATTEMPT)).toBeNull();
  });

  it("keeps another window's newer released and late lists once read, through a wipe", () => {
    const released = (operationId: string) => ({
      operationId,
      wallet: ACCOUNT,
      orderHash: null,
      attempt,
      releasedAt: Date.now(),
    });
    const lateHash = (digit: string) => `0x${digit.repeat(64)}`;
    recordReleasedForwardedSend(released("operation-1"));
    keepLateTransaction({ hash: lateHash("1"), chainId: 1 });
    inAnotherWindow(() => {
      recordReleasedForwardedSend(released("operation-2"));
      keepLateTransaction({ hash: lateHash("2"), chainId: 1 });
    });
    // This window reads the newer lists; then localStorage is wiped.
    expect(readReleasedForwardedSends()).toHaveLength(2);
    expect(readKeptLateTransactions(DESKTOP_LATE_TRANSACTIONS_KEY)).toHaveLength(2);
    localStorage.clear();
    expect(readReleasedForwardedSends().map((item) => item.operationId)).toEqual([
      "operation-1",
      "operation-2",
    ]);
    expect(
      readKeptLateTransactions(DESKTOP_LATE_TRANSACTIONS_KEY).map((item) => item.hash)
    ).toEqual([lateHash("1"), lateHash("2")]);
  });

  it("calls a send quiet only once the browser can no longer answer and nothing new was sent", async () => {
    const record = { nonce: 7, startedAt: 0 };
    const twentyMinutes = 20 * 60 * 1000;
    await expect(
      forwardedSendWasQuiet(client(7, 7), ACCOUNT, record, twentyMinutes - 1)
    ).resolves.toBe("tooEarly");
    await expect(
      forwardedSendWasQuiet(client(7, 7), ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("quiet");
    await expect(
      forwardedSendWasQuiet(client(7, 8), ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("sent");
    await expect(
      forwardedSendWasQuiet(client(8, 8), ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("sent");
    const failing = {
      getTransactionCount: jest.fn(async () => {
        throw new Error("rpc");
      }),
    } as unknown as CountClient;
    await expect(
      forwardedSendWasQuiet(failing, ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("unavailable");
  });
});
