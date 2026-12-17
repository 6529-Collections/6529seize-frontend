import type { Hex } from "viem";
import type { Config } from "wagmi";
import { ChainGatewayError, chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import { readWalletBalance } from "@/lib/chain-identity/state";
import {
  countHeldUntil,
  holdCount,
  SETTLE_WINDOW_MS,
} from "@/lib/chain-waves/countHolds";
import { followInBlock } from "@/lib/chain-waves/inBlockWatch";
import {
  readSettlement,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";
import { countChainResult } from "@/lib/chain-waves/settlementWriter";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getReadiness: jest.fn(async () => ({ ready: true })),
    getOps: jest.fn(),
    readTx: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/state", () => ({
  ...jest.requireActual("@/lib/chain-identity/state"),
  readWalletBalance: jest.fn(),
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  readSettlement: jest.fn(),
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followInBlock: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(() => ({ keyType: 1, sign: jest.fn() })),
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
}));

const config = {} as Config;
const NOW = 1_800_000_000_000;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const DECISION: Hex = `0x${"db".repeat(32)}`;
const CURRENCY: Hex = `0x${"cc".repeat(32)}`;
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const TX: Hex = `0x${"c3".repeat(32)}`;
const SCOPE = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const FEE = 2_250_000_000_000_000n;
const EXPIRES = NOW + SETTLE_WINDOW_MS;

const read = readSettlement as jest.Mock;
const run = runOperation as jest.Mock;
const balance = readWalletBalance as jest.Mock;
const getOps = chainGateway.getOps as jest.Mock;

const settlement = (
  overrides: Partial<ChainSettlement> = {}
): ChainSettlement => ({
  decisionId: DECISION,
  counted: true,
  due: true,
  occurrence: 2,
  resultTime: NOW - 60_000,
  activeEntries: 40,
  scored: 12,
  perRequest: 20,
  ...overrides,
});

const draft = (expiresAt: number = EXPIRES, worst: bigint = FEE) => ({
  txId: TX,
  typedData: {
    primaryType: "SettlementRequest",
    message: { header: { expiresAt: String(expiresAt) } },
  },
  fee: {
    maxWork: "4200000",
    worst: worst.toString(),
    maxFee: worst.toString(),
    sizeBytes: 180,
  },
});

/** The wallet's own signer, as walletSigning built it for this write. */
const walletSign = (): jest.Mock =>
  (walletSigner as jest.Mock).mock.results[0]?.value.sign as jest.Mock;

/** The gateway drafts `drafted`; the signer runs; a block holds it. */
const signsAndLands = (drafted = draft()) =>
  run.mockImplementationOnce(
    async (
      _request: unknown,
      _type: unknown,
      signer: { sign: (value: unknown) => Promise<unknown> }
    ) => {
      await signer.sign(drafted);
      return { draft: drafted, status: { status: "in_block", height: 75_100 } };
    }
  );

/** The gateway drafts; the wallet signs; then the wait ends with `error`. */
const signsAndThrows = (error: Error) =>
  run.mockImplementationOnce(
    async (
      _request: unknown,
      _type: unknown,
      signer: { sign: (value: unknown) => Promise<unknown> }
    ) => {
      await signer.sign(draft());
      throw error;
    }
  );

/**
 * How a write ended: "resolved", or the error it threw, with its reason
 * and name when it is a ChainOperationError.
 */
const outcomeOf = (write: Promise<unknown>): Promise<unknown> =>
  write.then(
    () => "resolved",
    (error: unknown) =>
      error instanceof ChainOperationError
        ? {
            reason: error.reason,
            name: error.resultName,
            message: error.message,
          }
        : String(error)
  );

/** A refusal by this site, before anything went out. */
const refused = (name: string, message: string) => ({
  reason: "rejected",
  name,
  message,
});

const input = (overrides: Record<string, unknown> = {}) => ({
  decisionId: DECISION,
  scope: SCOPE,
  ...overrides,
});

let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  run.mockReset();
  read.mockReset();
  clock = jest.spyOn(Date, "now").mockReturnValue(NOW);
  read.mockResolvedValue(settlement());
  getOps.mockResolvedValue({ currencyAsset: CURRENCY });
  balance.mockResolvedValue(10n * FEE);
});

afterEach(() => {
  clock.mockRestore();
});

describe("countChainResult", () => {
  it("signs SETTLEMENT_REQUEST with the wallet for itself, in the settle series, for the entries left", async () => {
    signsAndLands();
    const onStage = jest.fn();
    const onSigned = jest.fn();

    await expect(
      countChainResult(config, WALLET, input({ onStage, onSigned }))
    ).resolves.toEqual({
      decisionId: DECISION,
      txId: TX,
      occurrence: 2,
      maxEntries: 20,
    });

    const [request, primaryType] = run.mock.calls[0] ?? [];
    expect(primaryType).toBe("SettlementRequest");
    expect(request).toEqual({
      opType: "SETTLEMENT_REQUEST",
      principal: ZERO_WORD,
      keyType: 1,
      signer: WALLET.toLowerCase(),
      nonceLane: 4,
      expiresAt: EXPIRES,
      body: { decisionId: DECISION, occurrence: 2, maxEntries: 20 },
    });
    expect(walletSign()).toHaveBeenCalledTimes(1);
    expect(balance).toHaveBeenCalledWith(WALLET, CURRENCY, undefined);
    expect(onStage.mock.calls.map(([stage]) => stage)).toEqual([
      "preparing",
      "wallet",
      "sending",
    ]);
    expect(onSigned).toHaveBeenCalledWith(TX, EXPIRES);
    expect(followInBlock).toHaveBeenCalledWith(
      TX,
      "SettlementRequest",
      EXPIRES,
      { status: "in_block", height: 75_100 },
      { scope: SCOPE, wallet: WALLET }
    );
  });

  it("asks for no more entries than are left", async () => {
    read.mockResolvedValue(settlement({ scored: 35 }));
    signsAndLands();
    await expect(
      countChainResult(config, WALLET, input())
    ).resolves.toMatchObject({ maxEntries: 5 });
  });

  it("names the decision by its chain id when the page has its 6529.io id", async () => {
    signsAndLands();
    await countChainResult(config, WALLET, input({ decisionId: SCOPE }));
    const [asked] = read.mock.calls[0] ?? [];
    expect(asked).toMatch(/^0x[0-9a-f]{64}$/);
    expect(asked).not.toBe(DECISION);
  });

  it.each([
    [
      "a decision that isn't on the 6529 Network",
      null,
      "NOT_ON_CHAIN",
      "This decision isn't on the 6529 Network.",
    ],
    [
      "a decision with no result times",
      settlement({ counted: false, due: false }),
      "NO_RESULT_TIMES",
      "This decision has no result times, so it has no result to count.",
    ],
    [
      "a result that isn't waiting",
      settlement({ due: false }),
      "NOT_DUE",
      "This decision has no result waiting to be counted. It may have just been counted. Nothing was signed.",
    ],
  ])("refuses %s before any draft", async (_name, head, name, sentence) => {
    read.mockResolvedValue(head);
    expect(await outcomeOf(countChainResult(config, WALLET, input()))).toEqual(
      refused(name, sentence)
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses an id that names nothing, before any read", async () => {
    expect(
      await outcomeOf(
        countChainResult(config, WALLET, input({ decisionId: "not-an-id" }))
      )
    ).toEqual(
      refused("NOT_ON_CHAIN", "This decision isn't on the 6529 Network.")
    );
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses when the result moved on since the dialog opened", async () => {
    expect(
      await outcomeOf(
        countChainResult(config, WALLET, input({ shown: { occurrence: 1 } }))
      )
    ).toEqual(
      refused(
        "COUNTED_MEANWHILE",
        "Someone counted this result since you opened it. Nothing was signed."
      )
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("reads again just before the wallet, and asks it nothing once someone else counted", async () => {
    read
      .mockResolvedValueOnce(settlement())
      .mockResolvedValueOnce(settlement({ due: false, occurrence: 3 }));
    signsAndLands();
    expect(await outcomeOf(countChainResult(config, WALLET, input()))).toEqual(
      refused(
        "COUNTED_MEANWHILE",
        "Someone counted this result since you opened it. Nothing was signed."
      )
    );
    expect(read).toHaveBeenCalledTimes(2);
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("goes on when someone else's request scored more of the same result meanwhile", async () => {
    read
      .mockResolvedValueOnce(settlement())
      .mockResolvedValueOnce(settlement({ scored: 32 }));
    signsAndLands();
    await expect(
      countChainResult(config, WALLET, input())
    ).resolves.toBeDefined();
    expect(walletSign()).toHaveBeenCalledTimes(1);
  });

  it("refuses when the wallet holds less than the fee, before the wallet is asked", async () => {
    balance.mockResolvedValue(FEE - 1n);
    signsAndLands();
    const onFee = jest.fn();
    expect(
      await outcomeOf(countChainResult(config, WALLET, input({ onFee })))
    ).toEqual(
      refused(
        "FEE_SHORT",
        "This wallet doesn't have enough $fake6529 to pay the fee. Nothing was signed. With this wallet selected, open Transactions and choose Find the $fake6529 faucet. Count again once funded."
      )
    );
    expect(walletSign()).not.toHaveBeenCalled();
    expect(onFee).not.toHaveBeenCalled();
  });

  it("gives the checked draft's fee right before the wallet is asked", async () => {
    const order: string[] = [];
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        walletSign().mockImplementation(async () => {
          order.push("wallet");
        });
        await signer.sign(draft(EXPIRES, FEE + 7n));
        return {
          draft: draft(EXPIRES, FEE + 7n),
          status: { status: "in_block", height: 75_100 },
        };
      }
    );
    const onFee = jest.fn((fee: bigint) => {
      order.push(`fee ${fee.toString()}`);
    });
    await countChainResult(config, WALLET, input({ onFee }));
    expect(onFee).toHaveBeenCalledTimes(1);
    expect(order).toEqual([`fee ${(FEE + 7n).toString()}`, "wallet"]);
  });

  it("leaves the fee to the chain when the balance can't be read", async () => {
    balance.mockRejectedValue(
      new ChainGatewayError(
        0,
        "network",
        "The 6529 Network gateway did not answer."
      )
    );
    signsAndLands();
    await expect(
      countChainResult(config, WALLET, input())
    ).resolves.toBeDefined();
    expect(walletSign()).toHaveBeenCalledTimes(1);
  });

  it("refuses a draft that stays open past its window, before the wallet is asked", async () => {
    signsAndLands(draft(EXPIRES + 1));
    expect(await outcomeOf(countChainResult(config, WALLET, input()))).toEqual(
      refused(
        "LATE_DRAFT",
        "The 6529 Network gateway drafted this count to stay open longer than this site allows. Nothing was signed. Try again."
      )
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("says a signed count no block held yet is on its way", async () => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(draft());
        throw new ChainOperationError("timeout", "not yet");
      }
    );
    const onSigned = jest.fn();
    await expect(
      countChainResult(config, WALLET, input({ onSigned }))
    ).rejects.toEqual(
      new ChainOperationError(
        "timeout",
        "Your count was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you count again."
      )
    );
    expect(onSigned).toHaveBeenCalledWith(TX, EXPIRES);
  });

  it("holds a sent count no block took yet, and sends no second one of that result", async () => {
    signsAndThrows(new ChainOperationError("timeout", "not yet"));
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow(
      "Your count was sent to the 6529 Network but isn't in a block yet."
    );
    expect(countHeldUntil(settlement(), NOW)).toBe(EXPIRES);

    signsAndLands();
    const second = await outcomeOf(countChainResult(config, WALLET, input()));
    expect(second).toEqual(
      refused(
        "COUNT_HELD",
        "A count of this result sent from this browser isn't in a block yet, so nothing was signed. Check again in a few minutes."
      )
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("holds the count at the head the wallet signed against", async () => {
    read
      .mockResolvedValueOnce(settlement())
      .mockResolvedValueOnce(settlement({ scored: 32 }));
    signsAndThrows(new ChainOperationError("timeout", "not yet"));
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow(
      "isn't in a block yet"
    );
    expect(countHeldUntil(settlement({ scored: 32 }), NOW)).toBe(EXPIRES);
    expect(countHeldUntil(settlement({ scored: 33 }), NOW)).toBeNull();
  });

  it("lets the count go once a block took it, so the next one can go", async () => {
    signsAndLands();
    await countChainResult(config, WALLET, input());
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
    signsAndLands();
    await expect(
      countChainResult(config, WALLET, input())
    ).resolves.toBeDefined();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("lets the count go when a block refused it", async () => {
    signsAndThrows(
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: RESULT_NOT_DUE.",
        "RESULT_NOT_DUE"
      )
    );
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow(
      "RESULT_NOT_DUE"
    );
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
  });

  it("lets the count go when the gateway refused it", async () => {
    signsAndThrows(new ChainGatewayError(400, "BAD_REQUEST", "refused"));
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow(
      "refused"
    );
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
  });

  it("keeps the hold when its wait is stopped after it was sent", async () => {
    const stop = new AbortController();
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(draft());
        // The caller stops the wait just as a read of the sent count
        // answers 404, which awaitFinal passes on once stopped. Only the
        // stop keeps this from counting as the gateway's refusal.
        stop.abort();
        throw new ChainGatewayError(404, "NOT_FOUND", "stopped");
      }
    );
    await expect(
      countChainResult(config, WALLET, input(), stop.signal)
    ).rejects.toThrow("stopped");
    expect(countHeldUntil(settlement(), NOW)).toBe(EXPIRES);
  });

  it("holds nothing when the wallet declines to sign", async () => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        walletSign().mockRejectedValueOnce(new Error("User rejected"));
        return signer.sign(draft());
      }
    );
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow();
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
  });

  it("keeps another page's hold when a count started before it is declined", async () => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        // Another page signs its count while this one's prompt is open,
        // and this one is declined.
        walletSign().mockImplementationOnce(async () => {
          holdCount(settlement(), EXPIRES);
          throw new Error("User rejected");
        });
        return signer.sign(draft());
      }
    );
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow();
    expect(countHeldUntil(settlement(), NOW)).toBe(EXPIRES);
  });

  it("keeps another page's hold when the gateway refuses a count before its signature", async () => {
    run.mockImplementationOnce(async () => {
      // Another page signs its count while this one is drafted, and the
      // gateway refuses this one's draft.
      holdCount(settlement(), EXPIRES);
      throw new ChainGatewayError(400, "BAD_REQUEST", "draft refused");
    });
    await expect(countChainResult(config, WALLET, input())).rejects.toThrow(
      "draft refused"
    );
    expect(walletSign()).not.toHaveBeenCalled();
    expect(countHeldUntil(settlement(), NOW)).toBe(EXPIRES);
  });

  it("asks no wallet when another page's count was signed during this one's draft", async () => {
    const theirs = NOW + 300_000;
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        // Another page signs its count while this one is drafted.
        holdCount(settlement(), theirs);
        await signer.sign(draft());
        return { draft: draft(), status: { status: "in_block", height: 1 } };
      }
    );
    const outcome = await outcomeOf(countChainResult(config, WALLET, input()));
    expect(outcome).toEqual(
      refused(
        "COUNT_HELD",
        "A count of this result sent from this browser isn't in a block yet, so nothing was signed. Check again in a few minutes."
      )
    );
    expect(walletSign()).not.toHaveBeenCalled();
    expect(countHeldUntil(settlement(), NOW)).toBe(theirs);
  });

  it("sends nothing when another page's count was signed while this wallet was asked", async () => {
    const theirs = NOW + 300_000;
    let submitted = false;
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (value: unknown) => Promise<unknown> }
      ) => {
        // Another page's count is signed while this prompt is open.
        walletSign().mockImplementationOnce(async () => {
          holdCount(settlement(), theirs);
        });
        await signer.sign(draft());
        submitted = true;
        return { draft: draft(), status: { status: "in_block", height: 1 } };
      }
    );
    const outcome = await outcomeOf(countChainResult(config, WALLET, input()));
    expect(outcome).toEqual(
      refused(
        "COUNT_HELD_UNSENT",
        "A count of this result sent from this browser isn't in a block yet, so this one wasn't sent. Check again in a few minutes."
      )
    );
    expect(submitted).toBe(false);
    expect(countHeldUntil(settlement(), NOW)).toBe(theirs);
  });
});
