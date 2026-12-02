import type { Hex } from "viem";
import type { Config } from "wagmi";
import { txHeader, txIdOf, ZERO32 } from "@/lib/chain/codec/envelope";
import { SETTLEMENT_REQUEST } from "@/lib/chain/codec/ops";
import {
  chainGateway,
  chainGatewayGet,
  ChainGatewayError,
  type ChainDraft,
  type ChainDraftRequest,
} from "@/lib/chain-identity/gateway";
import { ChainOperationError, verifyDraft } from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import {
  estimateSettleFee,
  settleLane,
  settlementRequest,
  settleResult,
  TOO_MUCH_WORK,
} from "@/lib/chain-waves/settle";
import type { ChainSettlement } from "@/lib/chain-waves/settlement";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    draft: jest.fn(),
    submit: jest.fn(),
    getTx: jest.fn(),
    getOps: jest.fn(),
    getState: jest.fn(),
    getStatus: jest.fn(),
  },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(),
}));

const config = {} as Config;
const NETWORK_ID: Hex = `0x${"ab".repeat(32)}`;
const ASSET: Hex = `0x${"a5".repeat(32)}`;
const ONE = 10n ** 18n;
const FEE = 2n * 10n ** 15n;

/**
 * The shared settle lane vectors every client pins: [1,4,5,6,7][keccak256
 * of the id's 32 bytes mod 5]. Hashing the hex text instead gives other
 * lanes for most of them.
 */
const LANE_VECTORS: readonly (readonly [Hex, number])[] = [
  [`0x${"0".repeat(64)}`, 5],
  [`0x${"0".repeat(63)}1`, 6],
  [`0x${"f".repeat(64)}`, 1],
  [`0x${"0".repeat(63)}7`, 4],
  [`0x${"0".repeat(62)}13`, 7],
  [`0x${"db".repeat(32)}`, 4],
  [`0x${"d7".repeat(32)}`, 6],
  [`0x${"d3".repeat(32)}`, 7],
];
/** Decisions from the vectors: two on lane 4, two on lane 7, one on 6. */
const LANE_4: Hex = `0x${"0".repeat(63)}7`;
const LANE_4_TOO: Hex = `0x${"db".repeat(32)}`;
const LANE_7: Hex = `0x${"0".repeat(62)}13`;
const LANE_7_TOO: Hex = `0x${"d3".repeat(32)}`;
const LANE_6: Hex = `0x${"d7".repeat(32)}`;

/** Each test its own wallet: what a page holds per wallet stays per test. */
let walletSeed = 0x10;
const nextWallet = (): Hex => {
  walletSeed += 1;
  return `0x${walletSeed.toString(16).padStart(2, "0").repeat(20)}`;
};

const draftMock = chainGateway.draft as jest.Mock;
const submitMock = chainGateway.submit as jest.Mock;
const getTxMock = chainGateway.getTx as jest.Mock;
const getOpsMock = chainGateway.getOps as jest.Mock;
const getStateMock = chainGateway.getState as jest.Mock;
const getStatusMock = chainGateway.getStatus as jest.Mock;
const gatewayGet = chainGatewayGet as jest.Mock;
const sign = jest.fn();

const row = (
  decisionId: Hex,
  overrides: Partial<ChainSettlement> = {}
): ChainSettlement => ({
  decisionId,
  due: true,
  occurrence: 3,
  resultTime: 9_000,
  activeEntries: 27,
  count: null,
  maxEntriesPerRequest: 10,
  ...overrides,
});

/**
 * The gateway's draft of a request, its txId computed by the chain codec
 * from SETTLEMENT_REQUEST's schema: principal zero, the wallet's key, the
 * nonce lane the request names.
 */
function settleDraft(
  request: ChainDraftRequest,
  overrides: { readonly nonceLane?: number } = {}
): ChainDraft {
  const body = request.body as {
    readonly decisionId: Hex;
    readonly occurrence: number;
    readonly maxEntries: number;
  };
  const keyId: Hex = `0x${"00".repeat(12)}${(request.signer ?? "").slice(2)}`;
  const nonceLane = overrides.nonceLane ?? request.nonceLane ?? 0;
  const expiresAt = BigInt(Date.now() + 600_000);
  const header = txHeader({
    ruleVersion: 7,
    principal: ZERO32,
    keyType: 1,
    keyId,
    nonceLane,
    nonce: 2n,
    notBefore: 1n,
    expiresAt,
    feeMode: 3,
    maxFee: 9_000_000_000_000_000n,
    maxWork: 600_000n,
  });
  return {
    txId: txIdOf({ networkId: NETWORK_ID, header, op: SETTLEMENT_REQUEST, body }),
    opType: 0x0609,
    opName: "SETTLEMENT_REQUEST",
    opVersion: 1,
    typedData: {
      domain: { name: "6529 Network", version: "1", salt: NETWORK_ID },
      primaryType: "SettlementRequest",
      types: {},
      message: {
        header: {
          ruleVersion: 7,
          principal: ZERO32,
          keyType: 1,
          keyId,
          authRef: ZERO32,
          nonceLane,
          nonce: "2",
          notBefore: "1",
          expiresAt: expiresAt.toString(),
          ethRefNumber: "0",
          ethRefHash: ZERO32,
          feeMode: 3,
          sponsorRef: ZERO32,
          maxFee: "9000000000000000",
          maxWork: "600000",
          tipPerRU: "0",
        },
        body,
      },
    },
    unsigned: "0x4001",
    envelope: { networkId: NETWORK_ID, header: {} },
    signatures: [{ role: 0, keyType: 1, signer: request.signer ?? null }],
    fee: {
      maxWork: "600000",
      worst: FEE.toString(),
      maxFee: "9000000000000000",
      sizeBytes: 300,
    },
  };
}

/** The node's refusal of a draft over the most work a request may reserve. */
const overWork = () =>
  new ChainGatewayError(
    400,
    "bad_request",
    "This transaction needs at least 6100000, more than the 6000000 a transaction may reserve, so it can't be drafted."
  );

const draftedSizes = (): number[] =>
  draftMock.mock.calls.map(
    ([request]) => (request as ChainDraftRequest).body["maxEntries"] as number
  );

let rows: Record<string, ChainSettlement | null>;
let balance: bigint;

beforeEach(() => {
  jest.clearAllMocks();
  rows = {};
  for (const id of [LANE_4, LANE_4_TOO, LANE_7, LANE_7_TOO, LANE_6]) {
    rows[id] = row(id);
  }
  balance = ONE;
  gatewayGet.mockImplementation(async (path: string) => {
    const id = /\/v1\/decisions\/(0x[0-9a-f]{64})\/settlement$/.exec(path)?.[1];
    return id === undefined ? null : (rows[id] ?? null);
  });
  draftMock.mockImplementation(async (request: ChainDraftRequest) =>
    settleDraft(request)
  );
  getOpsMock.mockResolvedValue({ ruleVersion: 7, currencyAsset: ASSET });
  getStateMock.mockImplementation(async () => ({
    key: ZERO32,
    value: null,
    valueFields: { amount: balance.toString() },
  }));
  sign.mockResolvedValue(`0x${"11".repeat(64)}1b`);
  (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
  submitMock.mockResolvedValue({ txId: ZERO32, accepted: true });
  getTxMock.mockResolvedValue({ status: "final", height: 9 });
  // The node's head, early: no request's window has passed.
  getStatusMock.mockResolvedValue({ head: { time: 0 } });
});

describe("settleLane", () => {
  it.each(LANE_VECTORS)("puts %s on lane %i", (decisionId, lane) => {
    expect(settleLane(decisionId)).toBe(lane);
    // Hex case names the same bytes.
    expect(settleLane(decisionId.toUpperCase().replace("0X", "0x") as Hex)).toBe(
      lane
    );
  });

  it("uses only lanes 1, 4, 5, 6 and 7", () => {
    const lanes = new Set(LANE_VECTORS.map(([id]) => settleLane(id)));
    expect([...lanes].sort((a, b) => a - b)).toEqual([1, 4, 5, 6, 7]);
  });
});

describe("settlementRequest", () => {
  it("asks for SETTLEMENT_REQUEST at principal zero, signed by the wallet on the decision's nonce lane", () => {
    const wallet = nextWallet();
    const { request, primaryType } = settlementRequest(
      { decisionId: LANE_7, occurrence: 4, maxEntries: 10 },
      wallet
    );
    expect(primaryType).toBe("SettlementRequest");
    expect(request).toMatchObject({
      opType: "SETTLEMENT_REQUEST",
      principal: null,
      keyType: 1,
      signer: wallet,
      nonceLane: 7,
      body: { decisionId: LANE_7, occurrence: 4, maxEntries: 10 },
    });
    expect(request.keyId).toBeUndefined();
    expect(request.authRef).toBeUndefined();
  });

  it("is a draft the header check takes on its nonce lane and on no other", () => {
    const { request, primaryType } = settlementRequest(
      { decisionId: LANE_6, occurrence: 4, maxEntries: 10 },
      nextWallet()
    );
    expect(() =>
      verifyDraft(settleDraft(request), request, primaryType)
    ).not.toThrow();
    expect(() =>
      verifyDraft(settleDraft(request, { nonceLane: 0 }), request, primaryType)
    ).toThrow(ChainOperationError);
  });
});

describe("estimateSettleFee", () => {
  it("is the draft's worst case, drafted for the connected wallet at the node's size", async () => {
    const wallet = nextWallet();
    const estimate = await estimateSettleFee(row(LANE_4), wallet);
    expect(estimate.fee).toBe(FEE);
    expect(estimate.plan).toMatchObject({ fit: 10, n: 1, m: 3, maxEntries: 10 });
    expect(draftMock.mock.calls[0]?.[0]).toMatchObject({ signer: wallet });
  });

  it("drafts for the zero address with no wallet connected", async () => {
    await estimateSettleFee(row(LANE_4, { activeEntries: 1 }), null);
    expect(draftMock.mock.calls[0]?.[0]).toMatchObject({
      signer: `0x${"00".repeat(20)}`,
    });
    expect(sign).not.toHaveBeenCalled();
  });

  it("halves a request the node refuses for its work until one drafts, then looks for the most between", async () => {
    // This wallet's rules leave room for 4 entries a request.
    draftMock.mockImplementation(async (request: ChainDraftRequest) => {
      if ((request.body["maxEntries"] as number) > 4) {
        throw overWork();
      }
      return settleDraft(request);
    });
    const wallet = nextWallet();
    const first = await estimateSettleFee(row(LANE_7), wallet);
    expect(draftedSizes()).toEqual([10, 5, 2]);
    // Planned with the size that drafted: 27 entries, 2 a request.
    expect(first.plan).toMatchObject({ offered: 10, fit: 2, n: 1, m: 14 });
    draftMock.mockClear();
    await estimateSettleFee(row(LANE_7), wallet);
    await estimateSettleFee(row(LANE_7), wallet);
    const settled = await estimateSettleFee(row(LANE_7), wallet);
    expect(draftedSizes()).toEqual([3, 4, 4]);
    expect(settled.plan).toMatchObject({ fit: 4, n: 1, m: 7, maxEntries: 4 });
  });

  it("refuses plainly when even one entry is too much work", async () => {
    draftMock.mockRejectedValue(overWork());
    await expect(
      estimateSettleFee(row(LANE_4, { activeEntries: 3 }), nextWallet())
    ).rejects.toThrow(TOO_MUCH_WORK);
    expect(draftedSizes()).toEqual([3, 1]);
  });

  it("refuses while the node can't size a request", async () => {
    await expect(
      estimateSettleFee(row(LANE_4, { maxEntriesPerRequest: null }), nextWallet())
    ).rejects.toThrow("can't be sized yet");
    expect(draftMock).not.toHaveBeenCalled();
  });

  it("passes on any other refusal without halving", async () => {
    draftMock.mockRejectedValue(
      new ChainGatewayError(400, "bad_request", "maxEntries: not a number")
    );
    await expect(
      estimateSettleFee(row(LANE_4), nextWallet())
    ).rejects.toBeInstanceOf(ChainGatewayError);
    expect(draftedSizes()).toEqual([10]);
  });
});

describe("settleResult", () => {
  it("drafts the next request from the row, has the wallet sign once and waits until final", async () => {
    rows[LANE_6] = row(LANE_6, {
      count: { status: "counting", stage: "scoring", next: 20 },
    });
    const stages: string[] = [];
    await settleResult(
      config,
      nextWallet(),
      { decisionId: LANE_6, occurrence: 3 },
      (stage) => stages.push(stage)
    );
    // 27 entries, 20 counted: the last 7 close the count.
    expect(draftMock.mock.calls[0]?.[0]).toMatchObject({
      nonceLane: 6,
      body: { decisionId: LANE_6, occurrence: 3, maxEntries: 7 },
    });
    expect(sign).toHaveBeenCalledTimes(1);
    expect(submitMock).toHaveBeenCalledWith(
      "0x4001",
      [{ role: 0, keyType: 1, sig: `0x${"11".repeat(64)}1b` }],
      undefined
    );
    expect(stages).toEqual(["wallet", "sending"]);
  });

  it("drafts the settle at the size this wallet's request holds", async () => {
    draftMock.mockImplementation(async (request: ChainDraftRequest) => {
      if ((request.body["maxEntries"] as number) > 6) {
        throw overWork();
      }
      return settleDraft(request);
    });
    await settleResult(config, nextWallet(), { decisionId: LANE_6, occurrence: 3 });
    expect(draftedSizes()).toEqual([10, 5]);
    expect(sign).toHaveBeenCalledTimes(1);
  });

  it("asks for no signature when the wallet holds less than the fee", async () => {
    balance = FEE - 1n;
    await expect(
      settleResult(config, nextWallet(), { decisionId: LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({ values: { needed: FEE.toString() } });
    expect(sign).not.toHaveBeenCalled();
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("says already settled, with nothing charged, when the result is no longer due before drafting", async () => {
    const wallet = nextWallet();
    rows[LANE_6] = row(LANE_6, { due: false });
    await expect(
      settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({ resultName: "RESULT_NOT_DUE", values: {} });
    // A later result time already due is another result, not this one.
    rows[LANE_6] = row(LANE_6, { occurrence: 4 });
    await expect(
      settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({ resultName: "RESULT_NOT_DUE" });
    expect(draftMock).not.toHaveBeenCalled();
  });

  it.each(["RESULT_NOT_DUE", "DECISION_NOT_OPEN"])(
    "passes on %s from a block with the fee the request paid, read once",
    async (name) => {
      getTxMock.mockResolvedValueOnce({
        status: "failed",
        result: { code: "0x261b", name, detail: 0, feePaid: "1500000000000000" },
      });
      const wallet = nextWallet();
      await expect(
        settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
      ).rejects.toMatchObject({
        reason: "failed",
        resultName: name,
        values: { feePaid: "1500000000000000" },
      });
      // The fee came with the block's answer: no second read for it.
      expect(getTxMock).toHaveBeenCalledTimes(1);
      // The nonce lane is free again: the request was in a block.
      await expect(
        settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
      ).resolves.toBeUndefined();
    }
  );

  it("passes on a block's refusal as charged when the node doesn't say the fee", async () => {
    getTxMock.mockResolvedValueOnce({
      status: "failed",
      result: { code: "0x261b", name: "RESULT_NOT_DUE", detail: 0 },
    });
    await expect(
      settleResult(config, nextWallet(), { decisionId: LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({
      reason: "failed",
      resultName: "RESULT_NOT_DUE",
      values: {},
    });
    expect(getTxMock).toHaveBeenCalledTimes(1);
  });

  it("keeps one settle in flight per wallet and nonce lane", async () => {
    const wallet = nextWallet();
    let release: (value: unknown) => void = () => undefined;
    sign.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(`0x${"22".repeat(64)}1c`);
        })
    );
    const first = settleResult(config, wallet, {
      decisionId: LANE_4,
      occurrence: 3,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sign).toHaveBeenCalledTimes(1);

    // Another decision on the same nonce lane, from the same wallet: refused.
    await expect(
      settleResult(config, wallet, { decisionId: LANE_4_TOO, occurrence: 3 })
    ).rejects.toThrow(
      "This wallet is still sending a settle request. Try again when it finishes."
    );
    // The same decision again: refused too.
    await expect(
      settleResult(config, wallet, { decisionId: LANE_4, occurrence: 3 })
    ).rejects.toThrow(ChainOperationError);
    // Another nonce lane, or another wallet on that one: they go ahead.
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7, occurrence: 3 })
    ).resolves.toBeUndefined();
    await expect(
      settleResult(config, nextWallet(), { decisionId: LANE_4_TOO, occurrence: 3 })
    ).resolves.toBeUndefined();

    release(undefined);
    await expect(first).resolves.toBeUndefined();
    await expect(
      settleResult(config, wallet, { decisionId: LANE_4_TOO, occurrence: 3 })
    ).resolves.toBeUndefined();
  });

  it("frees the nonce lane when the wallet declines", async () => {
    const wallet = nextWallet();
    sign.mockRejectedValueOnce(
      Object.assign(new Error("User rejected the request."), { code: 4001 })
    );
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7, occurrence: 3 })
    ).rejects.toMatchObject({ code: 4001 });
    expect(submitMock).not.toHaveBeenCalled();
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7_TOO, occurrence: 3 })
    ).resolves.toBeUndefined();
  });

  it("frees the nonce lane when the gateway refuses to take the request", async () => {
    const wallet = nextWallet();
    submitMock.mockRejectedValueOnce(
      new ChainGatewayError(400, "rejected", "0x0301 NONCE, detail 0")
    );
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7, occurrence: 3 })
    ).rejects.toBeInstanceOf(ChainGatewayError);
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7_TOO, occurrence: 3 })
    ).resolves.toBeUndefined();
  });

  it("holds the nonce lane from the press, before the node drafts and picks the nonce", async () => {
    const wallet = nextWallet();
    let answer: () => void = () => undefined;
    draftMock.mockImplementationOnce(
      (request: ChainDraftRequest) =>
        new Promise((resolve) => {
          answer = () => resolve(settleDraft(request));
        })
    );
    const first = settleResult(config, wallet, {
      decisionId: LANE_7,
      occurrence: 3,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(draftMock).toHaveBeenCalledTimes(1);

    // The first draft hasn't answered: a second press on the lane is refused
    // plainly, and drafts nothing.
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7_TOO, occurrence: 3 })
    ).rejects.toThrow(
      "This wallet is still sending a settle request. Try again when it finishes."
    );
    expect(draftMock).toHaveBeenCalledTimes(1);

    answer();
    await expect(first).resolves.toBeUndefined();
    expect(sign).toHaveBeenCalledTimes(1);
    // Then the lane is free, and the next press drafts after the first.
    await expect(
      settleResult(config, wallet, { decisionId: LANE_7_TOO, occurrence: 3 })
    ).resolves.toBeUndefined();
    expect(
      draftMock.mock.calls.map(
        ([request]) => (request as ChainDraftRequest).body["decisionId"]
      )
    ).toEqual([LANE_7, LANE_7_TOO]);
  });

  describe("a request whose block isn't known", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("keeps the nonce lane through an unanswered submit, until the chain has the request", async () => {
      const wallet = nextWallet();
      submitMock.mockRejectedValueOnce(
        new ChainGatewayError(502, "http_502", "The gateway refused the request (502).")
      );
      getTxMock.mockResolvedValue(null);
      const first = settleResult(config, wallet, {
        decisionId: LANE_4,
        occurrence: 3,
      });
      const failed = expect(first).rejects.toMatchObject({
        reason: "timeout",
        resultName: "UNCONFIRMED",
      });
      await jest.advanceTimersByTimeAsync(40_000);
      await failed;

      // The chain doesn't know it yet, and its window is open: still held.
      await expect(
        settleResult(config, wallet, { decisionId: LANE_4_TOO, occurrence: 3 })
      ).rejects.toThrow("This wallet is still sending a settle request.");
      // Once a block has it, the nonce lane frees at the next settle.
      getTxMock
        .mockResolvedValueOnce({ status: "in_block", height: 12 })
        .mockResolvedValue({ status: "final", height: 13 });
      await expect(
        settleResult(config, wallet, { decisionId: LANE_4_TOO, occurrence: 3 })
      ).resolves.toBeUndefined();
    });

    it("keeps the nonce lane when the page stops waiting, while the node holds the request, until the chain is past its window", async () => {
      const wallet = nextWallet();
      getTxMock.mockResolvedValue({ status: "pending" });
      const controller = new AbortController();
      const first = settleResult(
        config,
        wallet,
        { decisionId: LANE_6, occurrence: 3 },
        undefined,
        controller.signal
      );
      const failed = expect(first).rejects.toMatchObject({ reason: "timeout" });
      await jest.advanceTimersByTimeAsync(3_000);
      controller.abort();
      await failed;
      const sent = (await draftMock.mock.results[0]?.value) as ChainDraft;
      const header = sent.typedData.message["header"] as { expiresAt: string };
      const lastChance = Number(header.expiresAt) + 600_000;

      // The node still holds it: kept, whatever the time.
      getStatusMock.mockResolvedValue({ head: { time: lastChance + 1 } });
      await expect(
        settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
      ).rejects.toThrow("This wallet is still sending a settle request.");
      // The node lost it, but by the chain's time it could still come in.
      getTxMock.mockResolvedValue(null);
      getStatusMock.mockResolvedValue({ head: { time: lastChance } });
      await expect(
        settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
      ).rejects.toThrow("This wallet is still sending a settle request.");
      // No head time to go by: kept.
      getStatusMock.mockRejectedValue(new Error("no answer"));
      await expect(
        settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
      ).rejects.toThrow("This wallet is still sending a settle request.");
      // Past its window and the clock room, by the chain's head: free.
      getStatusMock.mockResolvedValue({ head: { time: lastChance + 1 } });
      getTxMock
        .mockResolvedValueOnce(null)
        .mockResolvedValue({ status: "final", height: 20 });
      await expect(
        settleResult(config, wallet, { decisionId: LANE_6, occurrence: 3 })
      ).resolves.toBeUndefined();
    });
  });
});
