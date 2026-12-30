import type { Hex } from "viem";
import {
  VOTER,
  WALLET,
  WAVE,
} from "@/__tests__/lib/chain-waves/wavesDraftFixture";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { GRANT_SCOPE_FLAG } from "@/lib/chain/codec/ops";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import type { PtdhGrant } from "@/lib/chain-ptdh/gateway";
import { assertPtdhRateValue, readPtdhRate } from "@/lib/chain-ptdh/rateReads";
import { wavesGateway } from "@/lib/chain-waves/gateway";

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: {
    getState: jest.fn(),
    getIdentity: jest.fn(),
    getIdentityByWallet: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getWave: jest.fn(), getWaveRights: jest.fn() },
}));

const grantId: Hex = `0x${"ab".repeat(32)}`;
const grantor: Hex = `0x${"cd".repeat(32)}`;
const target: Hex = `0x${"ef".repeat(32)}`;
const actor = {
  principal: VOTER,
  signer: { kind: "wallet", address: WALLET },
} as const;
const input = { matter: "rep", target, category: "Art" } as const;
const wave = { matter: "waveRep", target: WAVE, category: "" } as const;
const grant: PtdhGrant = {
  grantId,
  index: 1,
  grantor,
  grantee: { kind: "identity", principalId: VOTER, wallet: null },
  amount: "100",
  held: "0",
  used: { rep: "80", nic: "10", waveRep: "50" },
  status: "pending",
  endDay: 20801,
  settleDay: 20800,
  cutDay: 0,
  votesEnded: false,
  scope: {
    scopeId: WAVE,
    flags: GRANT_SCOPE_FLAG.UNLIMITED,
    unlimited: true,
    nic: false,
    repAnyCategory: false,
    repCategories: [],
    waveRepAnyWave: false,
    waveRepWaves: [],
    allDecisions: false,
    waves: [],
    decisions: [],
    families: { rep: true, nic: true, waveRep: true, decisions: true },
  },
};
const walletGrant: PtdhGrant = {
  ...grant,
  grantee: { kind: "wallet", principalId: null, wallet: WALLET },
};
const walletActor = { ...actor, principal: null };

function identity(principalId: Hex): ChainIdentity {
  return {
    principalId,
    kind: "person",
    status: "active",
    handle: null,
    anchor: WALLET,
    primary: WALLET,
    wallets: [WALLET],
    profile: null,
    level: { level: 1, tdh: "200", tdhDay: 20800 },
  };
}

const budgetKey: Hex = `0x0703${grantor.slice(2)}01`;
const ratingKey: Hex = `0x0701${grantor.slice(2)}0101${target.slice(2)}${repCategoryId("Art").slice(2)}`;
const rating = {
  value: "-20",
  updatedHeight: "9007199254740993",
  viaGrant: grantId,
};
const budget = { spent: "190", count: 8 };
const state = new Map<Hex, Record<string, unknown>>();
const rights = {
  waveId: WAVE,
  principalId: grantor,
  active: true,
  waveOpen: true,
  isManager: false,
  canRead: true,
};
const waveRow = {
  waveId: WAVE,
  legacyId: null,
  version: 1,
  controller: target,
  status: "open",
  policyVersion: 1,
} as const;

beforeEach(() => {
  jest.resetAllMocks();
  state.clear();
  jest
    .mocked(chainGateway.getIdentity)
    .mockImplementation(async (id) => identity(id));
  jest
    .mocked(chainGateway.getIdentityByWallet)
    .mockResolvedValue(identity(VOTER));
  jest.mocked(chainGateway.getState).mockImplementation(async (key) => ({
    key,
    value: state.has(key) ? "0x01" : null,
    valueFields: state.get(key) ?? null,
  }));
  jest.mocked(wavesGateway.getWave).mockResolvedValue(waveRow);
  jest.mocked(wavesGateway.getWaveRights).mockResolvedValue(rights);
});

describe("readPtdhRate", () => {
  it("reads the grantor's rating and preserves the exact version and remaining headroom", async () => {
    state.set(ratingKey, rating).set(budgetKey, budget);
    const signal = new AbortController().signal;
    const facts = await readPtdhRate(actor, grant, input, signal);
    expect(facts).toEqual({
      current: -20n,
      priorVersion: 9007199254740993n,
      spent: 190n,
      cap: 200n,
      used: 80n,
      maxMagnitude: 30n,
    });
    expect(chainGateway.getState).toHaveBeenCalledWith(ratingKey, signal);
    expect(() => assertPtdhRateValue(facts, 30n)).not.toThrow();
    expect(() => assertPtdhRateValue(facts, 0n)).not.toThrow();
    expect(() => assertPtdhRateValue(facts, -31n)).toThrow();
    expect(() => assertPtdhRateValue(facts, -20n)).toThrow();
  });

  it("limits a new NIC rating to the grant's remaining NIC even when votes are pending", async () => {
    const facts = await readPtdhRate(actor, grant, {
      ...input,
      matter: "nic",
      category: "",
    });
    expect(facts).toMatchObject({
      priorVersion: 0n,
      current: 0n,
      maxMagnitude: 90n,
    });
    expect(chainGateway.getState).toHaveBeenCalledWith(
      `0x0701${grantor.slice(2)}0201${target.slice(2)}${ZERO32.slice(2)}`,
      undefined
    );
  });

  it("permits reductions when the grantor or grant is over budget", async () => {
    state.set(ratingKey, rating).set(budgetKey, { ...budget, spent: "201" });
    const facts = await readPtdhRate(actor, { ...grant, amount: "50" }, input);
    expect(facts.maxMagnitude).toBe(20n);
    expect(() => assertPtdhRateValue(facts, -19n)).not.toThrow();
  });

  it("uses state matter 3 and checks the grantor's wave access", async () => {
    const narrow = {
      ...grant,
      scope: {
        ...grant.scope,
        flags: 0,
        unlimited: false,
        waveRepWaves: [WAVE],
      },
    };
    const facts = await readPtdhRate(actor, narrow, wave);
    expect(facts.maxMagnitude).toBe(50n);
    expect(wavesGateway.getWaveRights).toHaveBeenCalledWith(
      WAVE,
      grantor,
      undefined
    );
    expect(chainGateway.getState).toHaveBeenCalledWith(
      `0x0701${grantor.slice(2)}0302${WAVE.slice(2)}${ZERO32.slice(2)}`,
      undefined
    );
  });

  it("refuses a wave controlled by or unreadable to the grantor", async () => {
    jest
      .mocked(wavesGateway.getWave)
      .mockResolvedValueOnce({ ...waveRow, controller: grantor });
    await expect(readPtdhRate(actor, grant, wave)).rejects.toMatchObject({
      resultName: "SELF_RATING",
    });
    const denied = { ...rights, canRead: false };
    jest.mocked(wavesGateway.getWaveRights).mockResolvedValueOnce(denied);
    await expect(readPtdhRate(actor, grant, wave)).rejects.toMatchObject({
      resultName: "PTDH_RATE_TARGET",
    });
  });

  it("matches a category by id, and never treats a decision scope as wave REP", async () => {
    const narrow = {
      ...grant,
      scope: {
        ...grant.scope,
        flags: 0,
        unlimited: false,
        waves: [WAVE],
        repCategories: [{ id: repCategoryId("ART"), name: "ART" }],
      },
    };
    await expect(readPtdhRate(actor, narrow, input)).resolves.toMatchObject({
      maxMagnitude: 20n,
    });
    await expect(readPtdhRate(actor, narrow, wave)).rejects.toMatchObject({
      resultName: "PTDH_OUT_OF_SCOPE",
    });
  });

  it.each([ZERO32, WAVE, null])("refuses another rating via %s", (viaGrant) => {
    state.set(ratingKey, { ...rating, viaGrant });
    return expect(readPtdhRate(actor, grant, input)).rejects.toMatchObject({
      resultName: "PTDH_RATING_NOT_OURS",
    });
  });

  it("checks the signing wallet's binding, including grants held directly", async () => {
    jest.mocked(chainGateway.getIdentityByWallet).mockResolvedValue(null);
    await expect(readPtdhRate(actor, grant, input)).rejects.toMatchObject({
      resultName: "PTDH_NOT_GRANTEE",
    });
    await expect(
      readPtdhRate(walletActor, walletGrant, input)
    ).resolves.toMatchObject({ maxMagnitude: 20n });
    jest
      .mocked(chainGateway.getIdentityByWallet)
      .mockResolvedValue(identity(target));
    await expect(
      readPtdhRate(walletActor, walletGrant, input)
    ).rejects.toMatchObject({ resultName: "SELF_RATING" });
  });

  it("refuses the grantor and a different grantee", async () => {
    await expect(
      readPtdhRate(actor, grant, { ...input, target: grantor })
    ).rejects.toMatchObject({ resultName: "SELF_RATING" });
    await expect(readPtdhRate(actor, walletGrant, input)).rejects.toMatchObject(
      { resultName: "PTDH_NOT_GRANTEE" }
    );
  });

  it("rejects a lapsed or ended grant", async () => {
    await expect(
      readPtdhRate(actor, { ...grant, endDay: 20800 }, input)
    ).rejects.toMatchObject({ resultName: "PTDH_LAPSED" });
    await expect(
      readPtdhRate(actor, { ...grant, status: "ended" }, input)
    ).rejects.toMatchObject({ resultName: "PTDH_NOT_LIVE" });
  });

  it("only permits smaller magnitudes for a merged target", async () => {
    state.set(ratingKey, rating).set(budgetKey, budget);
    jest
      .mocked(chainGateway.getIdentity)
      .mockResolvedValueOnce(identity(grantor))
      .mockResolvedValueOnce({ ...identity(target), status: "merged" });
    await expect(readPtdhRate(actor, grant, input)).resolves.toMatchObject({
      maxMagnitude: 19n,
    });
  });

  it("rejects a mismatched or incomplete gateway answer", async () => {
    jest
      .mocked(chainGateway.getState)
      .mockResolvedValueOnce({ key: grantId, value: null, valueFields: null });
    await expect(readPtdhRate(actor, grant, input)).rejects.toMatchObject({
      resultName: "PTDH_RATE_UNAVAILABLE",
    });
    state.set(budgetKey, { ...budget, spent: "19e1" });
    await expect(readPtdhRate(actor, grant, input)).rejects.toMatchObject({
      resultName: "PTDH_RATE_UNAVAILABLE",
    });
  });

  it("checks a reduction in progress and the grantor's rating count", async () => {
    state.set("0x0709", { rater: grantor, matter: 1 });
    await expect(readPtdhRate(actor, grant, input)).rejects.toMatchObject({
      resultName: "PTDH_RATE_UNAVAILABLE",
    });
    state.clear();
    state.set(budgetKey, { ...budget, count: 4096 });
    await expect(readPtdhRate(actor, grant, input)).resolves.toMatchObject({
      maxMagnitude: 0n,
    });
  });
});
