/**
 * @jest-environment node
 */
import { WaitForTransactionReceiptTimeoutError, type Hex, type TransactionReceipt } from "viem";

import { runAfterReplacement } from "@/components/stream-sepolia/replacedRetry";
import {
  feeHeadroom,
  SLOW_AFTER_MS,
  waitForOutcome,
  type SentTransaction,
  type WaitClient,
  type WaitPhase,
} from "@/components/stream-sepolia/txWait";

const HASH = `0x${"a1".repeat(32)}` as Hex;
const OTHER_HASH = `0x${"b2".repeat(32)}` as Hex;
const ACCOUNT = "0x4076eca4db9684fa1d9bfac231cb516889a33e5a" as const;

const receiptOf = (transactionHash: Hex) => ({ transactionHash, status: "success" }) as unknown as TransactionReceipt;
const timeout = () => new WaitForTransactionReceiptTimeoutError({ hash: HASH });

type Wait = WaitClient["waitForTransactionReceipt"];

/** A read client whose every answer the test sets. By default the node knows the transaction (nonce 8). */
function client(overrides: Partial<Record<keyof WaitClient, jest.Mock>> = {}) {
  return {
    waitForTransactionReceipt: jest.fn<ReturnType<Wait>, Parameters<Wait>>(() => Promise.reject(timeout())),
    getTransactionReceipt: jest.fn(() => Promise.reject(new Error("not found"))),
    getTransaction: jest.fn(() => Promise.resolve({ nonce: 8, maxFeePerGas: 100n })),
    getTransactionCount: jest.fn(() => Promise.resolve(8)),
    getBlock: jest.fn(() => Promise.resolve({ baseFeePerGas: 10n })),
    ...overrides,
  };
}

function wait(
  reads: WaitClient,
  extra: { fromWallet?: (hash: Hex) => Promise<SentTransaction | null>; now?: () => number; nonceBefore?: number | null } = {}
) {
  const phases: WaitPhase[] = [];
  const outcome = waitForOutcome({
    client: reads,
    hash: HASH,
    account: ACCOUNT,
    onPhase: (phase) => phases.push(phase),
    windowMs: 1,
    pauseMs: 0,
    ...extra,
  });
  return { outcome, phases };
}

describe("waitForOutcome", () => {
  it("keeps polling for the receipt when the wallet never answers its lookup", async () => {
    jest.useFakeTimers();
    try {
      const reads = client({
        getTransaction: jest.fn().mockRejectedValue(new Error("not seen")),
        waitForTransactionReceipt: jest.fn().mockRejectedValueOnce(timeout()).mockResolvedValueOnce(receiptOf(HASH)),
      });
      const fromWallet = jest.fn(() => new Promise<null>(() => {}));
      const { outcome } = wait(reads, { fromWallet });
      await jest.advanceTimersByTimeAsync(3000);
      await expect(outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
      expect(fromWallet).toHaveBeenCalledTimes(1);
      expect(reads.waitForTransactionReceipt).toHaveBeenCalledTimes(2);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it("resolves with the receipt of a transaction that was included", async () => {
    const reads = client({ waitForTransactionReceipt: jest.fn(() => Promise.resolve(receiptOf(HASH))) });
    await expect(wait(reads).outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
  });

  it("stops a bounded creation wait with its original hash on persistent pending state", async () => {
    const reads = client();
    let now = 0;
    await expect(waitForOutcome({
      client: reads, hash: HASH, account: ACCOUNT, pauseMs: 0, windowMs: 1, stopAfterMs: 5,
      now: () => now, onPhase: () => { now += 1; },
    })).rejects.toMatchObject({ certain: false, hash: HASH });
    expect(reads.waitForTransactionReceipt).toHaveBeenCalledTimes(5);
  });

  it("follows a speed-up: the same call sent again at a higher fee", async () => {
    const reads = client({
      waitForTransactionReceipt: jest.fn((args: Parameters<Wait>[0]) => {
        args.onReplaced({ reason: "repriced", transaction: { hash: OTHER_HASH } });
        return Promise.resolve(receiptOf(OTHER_HASH));
      }),
    });
    await expect(wait(reads).outcome).resolves.toEqual({ receipt: receiptOf(OTHER_HASH), hash: OTHER_HASH });
  });

  it("never takes another transaction's receipt for this one's", async () => {
    // What happened on 11 December 2026: a piece of art waited at a low fee, and the wallet's next
    // transaction (a bid) took its nonce. The old wait took the bid's receipt for the art's.
    for (const reason of ["replaced", "cancelled"] as const) {
      const reads = client({
        waitForTransactionReceipt: jest.fn((args: Parameters<Wait>[0]) => {
          args.onReplaced({ reason, transaction: { hash: OTHER_HASH } });
          return Promise.resolve(receiptOf(OTHER_HASH));
        }),
      });
      // The node saw what took its place, so this call is known not to have gone through.
      await expect(wait(reads).outcome).rejects.toMatchObject({ name: "TransactionGoneError", certain: true });
    }
  });

  it("ends when the sender's nonce has passed a transaction the site's node never saw", async () => {
    const reads = client({
      getTransaction: jest.fn(() => Promise.reject(new Error("not found"))),
      getTransactionCount: jest.fn(() => Promise.resolve(9)),
    });
    const fromWallet = jest.fn(() => Promise.resolve({ nonce: 8, feeCap: 4n }));
    // Only the nonce says so: a speed-up the node never saw may have gone through, so nothing is certain.
    await expect(wait(reads, { fromWallet }).outcome).rejects.toMatchObject({ name: "TransactionGoneError", certain: false });
    expect(fromWallet).toHaveBeenCalledWith(HASH);
    // The receipt was asked for again before giving up: a nonce read can be ahead of a receipt read.
    expect(reads.getTransactionReceipt.mock.calls.length).toBeGreaterThan(1);
  });

  it("takes the receipt when it shows up after the nonce", async () => {
    const reads = client({
      getTransactionCount: jest.fn(() => Promise.resolve(9)),
      getTransactionReceipt: jest.fn().mockRejectedValueOnce(new Error("not yet")).mockResolvedValue(receiptOf(HASH)),
    });
    await expect(wait(reads).outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
  });

  it("keeps waiting, and says so, while the fee offered is below the network's", async () => {
    const waitForTransactionReceipt = jest
      .fn<ReturnType<Wait>, Parameters<Wait>>()
      .mockRejectedValueOnce(timeout())
      .mockRejectedValueOnce(timeout())
      .mockResolvedValue(receiptOf(HASH));
    const reads = client({
      waitForTransactionReceipt,
      getTransaction: jest.fn(() => Promise.resolve({ nonce: 8, maxFeePerGas: 4n })),
      getBlock: jest.fn(() => Promise.resolve({ baseFeePerGas: 160n })),
    });
    const { outcome, phases } = wait(reads);
    await expect(outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
    expect(phases).toEqual(["underpriced", "underpriced"]);
  });

  it("says pending, then late, for a transaction whose fee is high enough", async () => {
    const waitForTransactionReceipt = jest
      .fn<ReturnType<Wait>, Parameters<Wait>>()
      .mockRejectedValueOnce(timeout())
      .mockRejectedValueOnce(timeout())
      .mockResolvedValue(receiptOf(HASH));
    const times = [0, 1_000, SLOW_AFTER_MS + 1];
    const { outcome, phases } = wait(client({ waitForTransactionReceipt }), { now: () => times.shift() ?? SLOW_AFTER_MS + 1 });
    await outcome;
    expect(phases).toEqual(["pending", "slow"]);
  });

  it("ends once the account's count has passed the count read before sending, when nothing reports the transaction", async () => {
    const reads = client({
      getTransaction: jest.fn(() => Promise.reject(new Error("not found"))),
      getTransactionCount: jest.fn(() => Promise.resolve(9)),
    });
    // The wallet does not answer either. Before sending the account's count was 8, so the nonce is at least 8.
    const { outcome, phases } = wait(reads, { fromWallet: () => Promise.resolve(null), nonceBefore: 8 });
    await expect(outcome).rejects.toMatchObject({ name: "TransactionGoneError", certain: false });
    // One more look first: an earlier pending transaction of the wallet may be what moved the count.
    expect(reads.waitForTransactionReceipt).toHaveBeenCalledTimes(2);
    expect(phases).toEqual(["pending"]);
    expect(reads.getTransactionReceipt.mock.calls.length).toBeGreaterThan(1);
  });

  it("takes the receipt of a transaction nothing reported, when it shows up as the count moves", async () => {
    const reads = client({
      getTransaction: jest.fn(() => Promise.reject(new Error("not found"))),
      getTransactionCount: jest.fn(() => Promise.resolve(9)),
      getTransactionReceipt: jest.fn().mockRejectedValueOnce(new Error("not yet")).mockResolvedValue(receiptOf(HASH)),
    });
    await expect(wait(reads, { nonceBefore: 8 }).outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
  });

  it("stops after five minutes of looks in which neither the node nor the wallet reports the transaction", async () => {
    const reads = client({
      getTransaction: jest.fn(() => Promise.reject(new Error("not found"))),
      // The account's count has not moved: nothing took the transaction's place.
      getTransactionCount: jest.fn(() => Promise.resolve(8)),
    });
    const fromWallet = jest.fn(() => Promise.reject(new Error("unsupported method")));
    const { outcome, phases } = wait(reads, { fromWallet, nonceBefore: 8 });
    await expect(outcome).rejects.toMatchObject({ name: "TransactionGoneError", certain: false });
    expect(reads.waitForTransactionReceipt).toHaveBeenCalledTimes(10);
    // It kept asking both, and said it was waiting until then.
    expect(fromWallet).toHaveBeenCalledTimes(10);
    expect(phases).toHaveLength(9);
  });

  it("keeps waiting at first while it knows neither the nonce nor the fee", async () => {
    const waitForTransactionReceipt = jest
      .fn<ReturnType<Wait>, Parameters<Wait>>()
      .mockRejectedValueOnce(timeout())
      .mockResolvedValue(receiptOf(HASH));
    const reads = client({
      waitForTransactionReceipt,
      getTransaction: jest.fn(() => Promise.reject(new Error("not found"))),
      // A later count alone proves nothing without the transaction's own nonce or the count before sending.
      getTransactionCount: jest.fn(() => Promise.resolve(50)),
    });
    const { outcome, phases } = wait(reads);
    await expect(outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
    expect(phases).toEqual(["pending"]);
  });

  it("treats a failed read as no news", async () => {
    const waitForTransactionReceipt = jest
      .fn<ReturnType<Wait>, Parameters<Wait>>()
      .mockRejectedValueOnce(new Error("429"))
      .mockResolvedValue(receiptOf(HASH));
    const reads = client({ waitForTransactionReceipt });
    const { outcome, phases } = wait(reads);
    await expect(outcome).resolves.toEqual({ receipt: receiptOf(HASH), hash: HASH });
    expect(phases).toEqual([]);
    expect(reads.getTransactionCount).not.toHaveBeenCalled();
  });
});

describe("feeHeadroom", () => {
  it("asks for twice the base fee plus the suggested tip", () => {
    expect(feeHeadroom({ baseFee: 1_000n, gasPrice: 1_150n })).toEqual({ maxFeePerGas: 2_150n, maxPriorityFeePerGas: 150n });
  });

  it.each([null, undefined, 0n, 900n, 1_000n])("leaves the fee to the wallet without a positive tip (%s)", (gasPrice) => {
    expect(feeHeadroom({ baseFee: 1_000n, gasPrice })).toBeNull();
  });

  it("leaves the fee to the wallet when the base fee is unknown", () => {
    expect(feeHeadroom({ baseFee: null, gasPrice: 5n })).toBeNull();
    expect(feeHeadroom({ baseFee: undefined, gasPrice: 5n })).toBeNull();
    expect(feeHeadroom({ baseFee: 0n, gasPrice: 5n })).toBeNull();
  });
});

describe("runAfterReplacement", () => {
  const replaced = Object.assign(new Error("replaced"), { errorName: "replaced" });
  const isReplaced = (error: unknown) => (error as { errorName?: string }).errorName === "replaced";

  it("passes a step that succeeds or fails for any other reason straight through", async () => {
    await expect(runAfterReplacement({ run: () => Promise.resolve(true), isReplaced })).resolves.toBe(true);
    const run = jest.fn(() => Promise.reject(new Error("reverted")));
    await expect(runAfterReplacement({ run, isReplaced })).rejects.toThrow("reverted");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("carries on when the chain shows the replaced step is done", async () => {
    // The wallet sent the same call again and it went through: the second look sends nothing.
    const run = jest.fn((canSend: boolean) => (canSend ? Promise.reject(replaced) : Promise.resolve(false)));
    await expect(runAfterReplacement({ run, isReplaced })).resolves.toBe(false);
    expect(run.mock.calls).toEqual([[true], [false]]);
  });

  it("shows the replacement when the step still has something to send", async () => {
    const run = jest.fn((canSend: boolean) => Promise.reject(canSend ? replaced : new Error("a prompt would open")));
    await expect(runAfterReplacement({ run, isReplaced })).rejects.toBe(replaced);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

it("keeps an observed displacement uncertain when receipt polling rejects", async () => {
  const reads = client();
  const replacement = { reason: "cancelled", transaction: { hash: OTHER_HASH } } as const;
  reads.waitForTransactionReceipt.mockImplementationOnce(async ({ onReplaced }) => {
    onReplaced(replacement);
    throw new Error("receipt not available");
  });
  await expect(waitForOutcome({
    client: reads, hash: HASH, account: ACCOUNT, stopAfterMs: 1_000, onPhase: jest.fn(),
  })).rejects.toMatchObject({ hash: HASH, certain: false, replacement });
  expect(reads.waitForTransactionReceipt).toHaveBeenCalledTimes(1);
});
