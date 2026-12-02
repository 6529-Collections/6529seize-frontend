import { keccak256, type Hex } from "viem";
import type { Config } from "wagmi";
import { txHeader, txIdOf, ZERO32 } from "@/lib/chain/codec/envelope";
import { SETTLEMENT_REQUEST } from "@/lib/chain/codec/ops";
import {
  chainGateway,
  chainGatewayGet,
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
  },
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(),
}));

const config = {} as Config;
const NETWORK_ID: Hex = `0x${"ab".repeat(32)}`;
const ASSET: Hex = `0x${"a5".repeat(32)}`;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const OTHER_WALLET: Hex = "0x2222222222222222222222222222222222222222";
/** keccak256 of each id ends in its nonce lane: 6, 5, 5 and 12. */
const DECISION_LANE_6: Hex = `0x${"11".repeat(32)}`;
const DECISION_LANE_5: Hex = `0x${"44".repeat(32)}`;
const OTHER_LANE_5: Hex = `0x${"66".repeat(32)}`;
const DECISION_LANE_12: Hex = `0x${"bb".repeat(32)}`;
const ONE = 10n ** 18n;
const FEE = 2n * 10n ** 15n;

const draftMock = chainGateway.draft as jest.Mock;
const submitMock = chainGateway.submit as jest.Mock;
const getTxMock = chainGateway.getTx as jest.Mock;
const getOpsMock = chainGateway.getOps as jest.Mock;
const getStateMock = chainGateway.getState as jest.Mock;
const gatewayGet = chainGatewayGet as jest.Mock;
const sign = jest.fn();

const row = (
  decisionId: Hex,
  overrides: Partial<ChainSettlement> = {}
): ChainSettlement => ({
  decisionId,
  due: true,
  occurrence: 3,
  resultTime: 1_764_000_000_000,
  activeEntries: 27,
  count: null,
  maxEntriesPerRequest: 10,
  draft: { body: { maxEntries: 10 } },
  ...overrides,
});

/**
 * The gateway's draft of a request, its txId computed by the chain codec
 * from SETTLEMENT_REQUEST's schema: principal zero, the wallet's key, the
 * nonce lane the request names.
 */
function settleDraft(
  request: ChainDraftRequest,
  overrides: { readonly nonceLane?: number; readonly worst?: bigint } = {}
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
  const txId = txIdOf({
    networkId: NETWORK_ID,
    header,
    op: SETTLEMENT_REQUEST,
    body,
  });
  return {
    txId,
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
      worst: (overrides.worst ?? FEE).toString(),
      maxFee: "9000000000000000",
      sizeBytes: 300,
    },
  };
}

const lastDraftRequest = (): ChainDraftRequest =>
  draftMock.mock.calls.at(-1)?.[0] as ChainDraftRequest;

let rows: Record<string, ChainSettlement | null>;
let balance: bigint;

beforeEach(() => {
  jest.clearAllMocks();
  rows = {
    [DECISION_LANE_6]: row(DECISION_LANE_6),
    [DECISION_LANE_5]: row(DECISION_LANE_5),
    [OTHER_LANE_5]: row(OTHER_LANE_5),
  };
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
});

describe("settleLane", () => {
  it("is keccak256(decisionId) mod 16", () => {
    for (const id of [DECISION_LANE_6, DECISION_LANE_5, DECISION_LANE_12]) {
      // The hash's last hex digit is the value mod 16.
      expect(settleLane(id)).toBe(Number.parseInt(keccak256(id).slice(-1), 16));
    }
    expect(settleLane(DECISION_LANE_6)).toBe(6);
    expect(settleLane(DECISION_LANE_5)).toBe(5);
    expect(settleLane(OTHER_LANE_5)).toBe(5);
    expect(settleLane(DECISION_LANE_12)).toBe(12);
  });
});

describe("settlementRequest", () => {
  it("asks for SETTLEMENT_REQUEST at principal zero, signed by the wallet on the decision's nonce lane", () => {
    const { request, primaryType } = settlementRequest(
      { decisionId: DECISION_LANE_12, occurrence: 4, maxEntries: 10 },
      WALLET
    );
    expect(primaryType).toBe("SettlementRequest");
    expect(request).toMatchObject({
      opType: "SETTLEMENT_REQUEST",
      principal: null,
      keyType: 1,
      signer: WALLET,
      nonceLane: 12,
      body: { decisionId: DECISION_LANE_12, occurrence: 4, maxEntries: 10 },
    });
    expect(request.keyId).toBeUndefined();
    expect(request.authRef).toBeUndefined();
  });

  it("is a draft the header check takes on its nonce lane and on no other", () => {
    const { request, primaryType } = settlementRequest(
      { decisionId: DECISION_LANE_12, occurrence: 4, maxEntries: 10 },
      WALLET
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
  it("is the draft's worst case, drafted for the connected wallet", async () => {
    await expect(
      estimateSettleFee(
        { decisionId: DECISION_LANE_6, occurrence: 3, maxEntries: 10 },
        WALLET
      )
    ).resolves.toBe(FEE);
    expect(lastDraftRequest().signer).toBe(WALLET);
  });

  it("drafts for the zero address with no wallet connected", async () => {
    await estimateSettleFee(
      { decisionId: DECISION_LANE_6, occurrence: 3, maxEntries: 1 },
      null
    );
    expect(lastDraftRequest().signer).toBe(`0x${"00".repeat(20)}`);
    expect(sign).not.toHaveBeenCalled();
  });
});

describe("settleResult", () => {
  it("drafts the next request from the row, has the wallet sign once and waits until final", async () => {
    rows[DECISION_LANE_6] = row(DECISION_LANE_6, {
      count: { status: "counting", stage: "scoring", next: 20 },
    });
    const stages: string[] = [];
    await settleResult(
      config,
      WALLET,
      { decisionId: DECISION_LANE_6, occurrence: 3 },
      (stage) => stages.push(stage)
    );
    // 27 entries, 20 counted: the last 7 close the count.
    expect(lastDraftRequest()).toMatchObject({
      nonceLane: 6,
      body: { decisionId: DECISION_LANE_6, occurrence: 3, maxEntries: 7 },
    });
    expect(sign).toHaveBeenCalledTimes(1);
    expect(submitMock).toHaveBeenCalledWith(
      "0x4001",
      [{ role: 0, keyType: 1, sig: `0x${"11".repeat(64)}1b` }],
      undefined
    );
    expect(stages).toEqual(["wallet", "sending"]);
  });

  it("asks for no signature when the wallet holds less than the fee", async () => {
    balance = FEE - 1n;
    const failure = settleResult(config, WALLET, {
      decisionId: DECISION_LANE_6,
      occurrence: 3,
    });
    await expect(failure).rejects.toMatchObject({
      values: { needed: FEE.toString() },
    });
    expect(sign).not.toHaveBeenCalled();
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("says already settled when the result is no longer due, before anything is drafted", async () => {
    rows[DECISION_LANE_6] = row(DECISION_LANE_6, { due: false });
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({ resultName: "RESULT_NOT_DUE" });
    // A later result time already due is another result, not this one.
    rows[DECISION_LANE_6] = row(DECISION_LANE_6, { occurrence: 4 });
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({ resultName: "RESULT_NOT_DUE" });
    expect(draftMock).not.toHaveBeenCalled();
  });

  it("passes on the chain's RESULT_NOT_DUE when another request counted it first", async () => {
    getTxMock.mockResolvedValue({
      status: "failed",
      result: { code: "0x261b", name: "RESULT_NOT_DUE", detail: 0 },
    });
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_6, occurrence: 3 })
    ).rejects.toMatchObject({ reason: "failed", resultName: "RESULT_NOT_DUE" });
    // The nonce lane is free again: the request was in a block.
    getTxMock.mockResolvedValue({ status: "final" });
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_6, occurrence: 3 })
    ).resolves.toBeUndefined();
  });

  it("keeps one settle in flight per wallet and nonce lane", async () => {
    let release: (value: unknown) => void = () => undefined;
    sign.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(`0x${"22".repeat(64)}1c`);
        })
    );
    const first = settleResult(config, WALLET, {
      decisionId: DECISION_LANE_5,
      occurrence: 3,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sign).toHaveBeenCalledTimes(1);

    // Another decision on the same nonce lane, from the same wallet: refused.
    await expect(
      settleResult(config, WALLET, { decisionId: OTHER_LANE_5, occurrence: 3 })
    ).rejects.toThrow(
      "This wallet is still sending a settle request. Try again when it finishes."
    );
    // The same decision again: refused too.
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_5, occurrence: 3 })
    ).rejects.toThrow(ChainOperationError);
    // Another nonce lane, or another wallet on that one: they go ahead.
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_6, occurrence: 3 })
    ).resolves.toBeUndefined();
    await expect(
      settleResult(config, OTHER_WALLET, {
        decisionId: OTHER_LANE_5,
        occurrence: 3,
      })
    ).resolves.toBeUndefined();

    release(undefined);
    await expect(first).resolves.toBeUndefined();
    // The first finished: its nonce lane is free.
    await expect(
      settleResult(config, WALLET, { decisionId: OTHER_LANE_5, occurrence: 3 })
    ).resolves.toBeUndefined();
  });

  it("frees the nonce lane when the wallet declines", async () => {
    sign.mockRejectedValueOnce(
      Object.assign(new Error("User rejected the request."), { code: 4001 })
    );
    await expect(
      settleResult(config, WALLET, { decisionId: DECISION_LANE_5, occurrence: 3 })
    ).rejects.toMatchObject({ code: 4001 });
    expect(submitMock).not.toHaveBeenCalled();
    await expect(
      settleResult(config, WALLET, { decisionId: OTHER_LANE_5, occurrence: 3 })
    ).resolves.toBeUndefined();
  });

  it("holds the nonce lane while a sent request's block isn't known, until it can't be included", async () => {
    jest.useFakeTimers();
    try {
      getTxMock.mockResolvedValue({ status: "pending" });
      const controller = new AbortController();
      const first = settleResult(
        config,
        WALLET,
        { decisionId: DECISION_LANE_5, occurrence: 3 },
        undefined,
        controller.signal
      );
      await jest.advanceTimersByTimeAsync(3_000);
      controller.abort();
      await expect(first).rejects.toMatchObject({ reason: "timeout" });

      await expect(
        settleResult(config, WALLET, { decisionId: OTHER_LANE_5, occurrence: 3 })
      ).rejects.toThrow("This wallet is still sending a settle request.");

      getTxMock.mockResolvedValue({ status: "final" });
      await jest.advanceTimersByTimeAsync(11 * 60_000 + 1);
      await expect(
        settleResult(config, WALLET, { decisionId: OTHER_LANE_5, occurrence: 3 })
      ).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
