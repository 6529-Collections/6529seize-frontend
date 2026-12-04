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
  resultTime: 9_000,
  activeEntries: 0,
  count: null,
  maxEntriesPerRequest: 10,
  ...overrides,
});

const decision = (
  decisionId: Hex,
  due: boolean,
  waveId: Hex = WAVE,
  number: number | null = 7
) => ({ decisionId, waveId, due, status: "published", number });

describe("settlePlan", () => {
  it("closes a count of no entries with one request", () => {
    // count.rs: the closing unit runs at once for no entries.
    expect(settlePlan(row({ activeEntries: 0 }))).toEqual({
      offered: 10,
      fit: 10,
      counted: 0,
      n: 1,
      m: 1,
      maxEntries: 1,
    });
  });

  it("counts three entries two a request in two requests", () => {
    // The decision life in chain-exec's results_with_votes: three entries,
    // a request of 2 counts 2 of 3 units, the next the last one and closes.
    const first = row({ activeEntries: 3, maxEntriesPerRequest: 2 });
    expect(settlePlan(first)).toEqual({
      offered: 2,
      fit: 2,
      counted: 0,
      n: 1,
      m: 2,
      maxEntries: 2,
    });
    const second = row({
      activeEntries: 3,
      maxEntriesPerRequest: 2,
      count: { status: "counting", stage: "scoring", next: 2 },
    });
    expect(settlePlan(second)).toEqual({
      offered: 2,
      fit: 2,
      counted: 2,
      n: 2,
      m: 2,
      maxEntries: 1,
    });
  });

  it("splits 27 entries ten a request into three, and says which is next", () => {
    expect(settlePlan(row({ activeEntries: 27 }))).toMatchObject({
      n: 1,
      m: 3,
      maxEntries: 10,
    });
    const last = row({
      activeEntries: 27,
      count: { status: "counting", stage: "scoring", next: 20 },
    });
    expect(settlePlan(last)).toMatchObject({ counted: 20, n: 3, m: 3, maxEntries: 7 });
  });

  it("plans with what this wallet's request holds, when it holds fewer", () => {
    expect(settlePlan(row({ activeEntries: 27 }), 4)).toMatchObject({
      offered: 10,
      fit: 4,
      n: 1,
      m: 7,
      maxEntries: 4,
    });
    expect(settlePlan(row({ activeEntries: 27 }), 40)).toMatchObject({ fit: 10 });
  });

  it("has no plan while the node can't size a request", () => {
    expect(settlePlan(row({ maxEntriesPerRequest: null }))).toBeNull();
    expect(settlePlan(row({ maxEntriesPerRequest: 0 }))).toBeNull();
  });
});

describe("dueSettlements", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    gatewayGet.mockImplementation(async (path: string) =>
      path === `/v1/decisions/${DUE}/settlement` ? row() : null
    );
  });

  it("finds a wave's due results with their decision numbers, reading a row only for a due decision", async () => {
    getWaveDecisions.mockResolvedValue([
      decision(DUE, true),
      decision(NOT_DUE, false),
      decision(`0x${"d3".repeat(32)}`, true, OTHER_WAVE),
    ]);
    await expect(
      dueSettlements({ decisionId: null, waveId: WAVE })
    ).resolves.toEqual([{ row: row(), decisionNumber: 7 }]);
    expect(gatewayGet).toHaveBeenCalledTimes(1);
    expect(gatewayGet).toHaveBeenCalledWith(
      `/v1/decisions/${DUE}/settlement`,
      expect.objectContaining({ query: { at: "head" }, nullOn404: true })
    );
  });

  it("gives no number when the gateway gives none", async () => {
    getWaveDecisions.mockResolvedValue([decision(DUE, true, WAVE, null)]);
    await expect(
      dueSettlements({ decisionId: null, waveId: WAVE })
    ).resolves.toEqual([{ row: row(), decisionNumber: null }]);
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
    ).resolves.toEqual([{ row: row(), decisionNumber: 7 }]);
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
