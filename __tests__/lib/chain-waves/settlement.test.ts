import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { entryGateway } from "@/lib/chain-waves/entryGateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import {
  dueSettlements,
  settlePlan,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getDecision: jest.fn() },
}));
jest.mock("@/lib/chain-waves/entryGateway", () => ({
  entryGateway: { getWaveDecisions: jest.fn() },
}));

const WAVE: Hex = `0x${"05".repeat(32)}`;
const OTHER_WAVE: Hex = `0x${"06".repeat(32)}`;
const DUE: Hex = `0x${"d1".repeat(32)}`;
const NOT_DUE: Hex = `0x${"d2".repeat(32)}`;

const gatewayGet = chainGatewayGet as jest.Mock;
const getDecision = wavesGateway.getDecision as jest.Mock;
const getWaveDecisions = entryGateway.getWaveDecisions as jest.Mock;

const row = (overrides: Partial<ChainSettlement> = {}): ChainSettlement => ({
  decisionId: DUE,
  due: true,
  occurrence: 2,
  resultTime: 1_764_000_000_000,
  activeEntries: 0,
  count: null,
  maxEntriesPerRequest: 10,
  draft: { body: { maxEntries: 10 } },
  ...overrides,
});

const decision = (decisionId: Hex, due: boolean, waveId: Hex = WAVE) => ({
  decisionId,
  waveId,
  due,
  status: "published",
});

describe("settlePlan", () => {
  it("takes one request for no entries, or for as many as one request counts", () => {
    expect(settlePlan(row({ activeEntries: 0 }))).toEqual({
      counted: 0,
      n: 1,
      m: 1,
      maxEntries: 1,
    });
    expect(settlePlan(row({ activeEntries: 10 }))).toEqual({
      counted: 0,
      n: 1,
      m: 1,
      maxEntries: 10,
    });
  });

  it("splits a larger count into requests, and says which one is next", () => {
    expect(settlePlan(row({ activeEntries: 27 }))).toMatchObject({
      n: 1,
      m: 3,
      maxEntries: 10,
    });
    const underWay = row({
      activeEntries: 27,
      count: { status: "counting", stage: "scoring", next: 10 },
    });
    expect(settlePlan(underWay)).toEqual({
      counted: 10,
      n: 2,
      m: 3,
      maxEntries: 10,
    });
    const last = row({
      activeEntries: 27,
      count: { status: "counting", stage: "scoring", next: 20 },
    });
    expect(settlePlan(last)).toEqual({
      counted: 20,
      n: 3,
      m: 3,
      maxEntries: 7,
    });
  });

  it("falls back to the gateway's own request size while the node can't size one", () => {
    const unsized = row({
      activeEntries: 9,
      maxEntriesPerRequest: null,
      draft: { body: { maxEntries: 4 } },
    });
    expect(settlePlan(unsized)).toMatchObject({ m: 3, maxEntries: 4 });
    expect(
      settlePlan(row({ activeEntries: 3, maxEntriesPerRequest: null, draft: null }))
    ).toMatchObject({ m: 3, maxEntries: 1 });
  });
});

describe("dueSettlements", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    gatewayGet.mockImplementation(async (path: string) =>
      path === `/v1/decisions/${DUE}/settlement` ? row() : null
    );
  });

  it("finds a wave's due results, reading a row only for a due decision", async () => {
    getWaveDecisions.mockResolvedValue([
      decision(DUE, true),
      decision(NOT_DUE, false),
      decision(`0x${"d3".repeat(32)}`, true, OTHER_WAVE),
    ]);
    await expect(
      dueSettlements({ decisionId: null, waveId: WAVE })
    ).resolves.toEqual([row()]);
    expect(gatewayGet).toHaveBeenCalledTimes(1);
    expect(gatewayGet).toHaveBeenCalledWith(
      `/v1/decisions/${DUE}/settlement`,
      expect.objectContaining({ query: { at: "head" }, nullOn404: true })
    );
  });

  it("finds nothing when no decision is due", async () => {
    getWaveDecisions.mockResolvedValue([decision(NOT_DUE, false)]);
    await expect(
      dueSettlements({ decisionId: null, waveId: WAVE })
    ).resolves.toEqual([]);
    expect(gatewayGet).not.toHaveBeenCalled();
  });

  it("checks one decision, in its wave", async () => {
    getDecision.mockResolvedValue(decision(DUE, true));
    await expect(
      dueSettlements({ decisionId: DUE, waveId: WAVE })
    ).resolves.toEqual([row()]);
    await expect(
      dueSettlements({ decisionId: DUE, waveId: OTHER_WAVE })
    ).resolves.toEqual([]);
    getDecision.mockResolvedValue(decision(DUE, false));
    await expect(
      dueSettlements({ decisionId: DUE, waveId: WAVE })
    ).resolves.toEqual([]);
  });

  it("leaves out a row that isn't due or names another decision", async () => {
    getDecision.mockResolvedValue(decision(DUE, true));
    gatewayGet.mockResolvedValueOnce(row({ due: false }));
    await expect(
      dueSettlements({ decisionId: DUE, waveId: null })
    ).resolves.toEqual([]);
    gatewayGet.mockResolvedValueOnce(row({ decisionId: NOT_DUE }));
    await expect(
      dueSettlements({ decisionId: DUE, waveId: null })
    ).resolves.toEqual([]);
  });
});
