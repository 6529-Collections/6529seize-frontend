import type { Hex } from "viem";
import { NETWORK_SETTLE_LANE_VECTORS } from "@/__tests__/fixtures/desktop-wallet-network/vectors";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { checkNetworkMessage } from "@/lib/desktop/wallet-network/check";
import {
  entriesLeft,
  entriesToCount,
  needsMoreThanOne,
  readSettlement,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";
import { settlementRequest } from "@/lib/chain-waves/settlementOps";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;

const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const DECISION: Hex = `0x${"db".repeat(32)}`;
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const NOW = 1_800_000_000_000;
const actor = { kind: "wallet", address: WALLET } as const;

const answer = (overrides: Record<string, unknown> = {}) => ({
  decisionId: DECISION,
  counted: true,
  due: true,
  status: "published",
  phase: "open",
  occurrence: 2,
  resultTime: NOW - 60_000,
  activeEntries: 40,
  count: null,
  maxEntriesPerRequest: 29,
  draft: null,
  ...overrides,
});

const settlement = (
  overrides: Partial<ChainSettlement> = {}
): ChainSettlement => ({
  decisionId: DECISION,
  counted: true,
  due: true,
  occurrence: 2,
  resultTime: NOW - 60_000,
  activeEntries: 40,
  scored: 0,
  perRequest: 29,
  ...overrides,
});

beforeEach(() => {
  get.mockReset();
});

describe("settlementRequest", () => {
  it("asks for a count with principal zero, the wallet's own key, in the decision's settle series", () => {
    expect(
      settlementRequest(actor, {
        decisionId: `0x${"DB".repeat(32)}`,
        occurrence: 2,
        maxEntries: 27,
        expiresAt: NOW + 600_000,
      })
    ).toEqual({
      primaryType: "SettlementRequest",
      request: {
        opType: "SETTLEMENT_REQUEST",
        principal: ZERO_WORD,
        keyType: 1,
        signer: WALLET.toLowerCase(),
        nonceLane: 4,
        expiresAt: NOW + 600_000,
        body: { decisionId: DECISION, occurrence: 2, maxEntries: 27 },
      },
    });
  });

  it.each(NETWORK_SETTLE_LANE_VECTORS.map((row) => [row.decisionId, row.lane]))(
    "signs %s in its pinned settle series %i",
    (decisionId, pinned) => {
      expect(
        settlementRequest(actor, {
          decisionId: decisionId as Hex,
          occurrence: 0,
          maxEntries: 1,
          expiresAt: NOW,
        }).request.nonceLane
      ).toBe(pinned);
    }
  );

  it("refuses a session key, which the chain never takes for a count", () => {
    expect(() =>
      settlementRequest(
        { kind: "session", keyId: ZERO_WORD, grantId: ZERO_WORD },
        { decisionId: DECISION, occurrence: 0, maxEntries: 1, expiresAt: NOW }
      )
    ).toThrow(
      new ChainOperationError(
        "rejected",
        "Only a wallet can ask the 6529 Network to count a result. Nothing was signed."
      )
    );
  });

  it("drafts a count 6529 Desktop's wallet checks take", () => {
    const { request, primaryType } = settlementRequest(actor, {
      decisionId: DECISION,
      occurrence: 2,
      maxEntries: 27,
      expiresAt: NOW + 600_000,
    });
    const header = {
      ruleVersion: 7,
      principal: request.principal,
      keyType: request.keyType,
      keyId: `0x${"00".repeat(12)}${WALLET.slice(2)}`,
      authRef: ZERO_WORD,
      nonceLane: request.nonceLane,
      nonce: "3",
      notBefore: String(NOW),
      expiresAt: String(request.expiresAt),
      ethRefNumber: "0",
      ethRefHash: ZERO_WORD,
      feeMode: 3,
      sponsorRef: ZERO_WORD,
      maxFee: "2250000000000000",
      maxWork: "5800000",
      tipPerRU: "0",
    };
    const fields = (
      pinnedTypes(primaryType)?.["SettlementRequestBody"] ?? []
    ).map((field) => field.name);
    const check = (nonceLane: unknown) =>
      checkNetworkMessage(
        primaryType,
        { header: { ...header, nonceLane }, body: request.body },
        fields,
        WALLET,
        NOW + 1_000
      );
    expect(check(request.nonceLane)).toMatchObject({
      ok: true,
      value: { operation: "SettlementRequest", principal: null },
    });
    // The same request in the series money moves in is refused.
    expect(check(0)).toEqual({ ok: false, problem: "network-rule" });
  });
});

describe("readSettlement", () => {
  it("reads the decision's next result at the head", async () => {
    get.mockResolvedValueOnce(
      answer({ count: { status: 1, stage: 1, next: 12 } })
    );
    await expect(readSettlement(`0x${"DB".repeat(32)}`)).resolves.toEqual(
      settlement({ scored: 12 })
    );
    expect(get).toHaveBeenCalledWith(`/v1/decisions/${DECISION}/settlement`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
  });

  it("is null for a decision that isn't on the 6529 Network", async () => {
    get.mockResolvedValueOnce(null);
    await expect(readSettlement(DECISION)).resolves.toBeNull();
  });

  it("reads no most per request when the gateway can't say", async () => {
    get.mockResolvedValueOnce(answer({ maxEntriesPerRequest: null }));
    await expect(readSettlement(DECISION)).resolves.toMatchObject({
      perRequest: null,
    });
  });

  it("refuses an answer for another decision", async () => {
    get.mockResolvedValueOnce(answer({ decisionId: `0x${"d3".repeat(32)}` }));
    await expect(readSettlement(DECISION)).rejects.toEqual(
      new ChainOperationError(
        "draft_mismatch",
        "The 6529 Network gateway answered for a different object. Nothing was signed."
      )
    );
  });

  it.each([
    ["a due that isn't a yes or no", { due: "true" }],
    ["an occurrence below 0", { occurrence: -1 }],
    ["entries that aren't whole", { activeEntries: 1.5 }],
    ["a most per request of 0", { maxEntriesPerRequest: 0 }],
    ["a count with no place", { count: { status: 1 } }],
  ])("refuses %s", async (_name, overrides) => {
    get.mockResolvedValueOnce(answer(overrides));
    await expect(readSettlement(DECISION)).rejects.toMatchObject({
      reason: "draft_mismatch",
    });
  });

  it("refuses an id that isn't a chain id before any read", async () => {
    await expect(readSettlement("0x12" as Hex)).rejects.toThrow(RangeError);
    expect(get).not.toHaveBeenCalled();
  });
});

describe("how many entries a count asks for", () => {
  it("asks for those left, up to the most one request scores", () => {
    expect(entriesToCount(settlement({ scored: 0 }))).toBe(29);
    expect(entriesToCount(settlement({ scored: 30 }))).toBe(10);
    expect(entriesLeft(settlement({ scored: 30 }))).toBe(10);
  });

  it("asks for 1 when none are left, so the count closes", () => {
    expect(entriesToCount(settlement({ scored: 40 }))).toBe(1);
    expect(entriesToCount(settlement({ activeEntries: 0 }))).toBe(1);
  });

  it("asks for 1 when the gateway can't say the most", () => {
    expect(entriesToCount(settlement({ perRequest: null }))).toBe(1);
  });

  it("says when the result needs more than one count", () => {
    expect(needsMoreThanOne(settlement())).toBe(true);
    expect(needsMoreThanOne(settlement({ scored: 11 }))).toBe(false);
  });
});
