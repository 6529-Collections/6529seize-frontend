import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { findChainIdentity } from "@/lib/chain-identity/ratings";
import { ptdhGateway, type PtdhGrant } from "@/lib/chain-ptdh/gateway";
import { readRecipient } from "@/lib/chain-ptdh/grantReads";
import { readProxyTdh } from "@/lib/chain-ptdh/reads";

jest.mock("@/lib/chain-identity/ratings", () => ({
  findChainIdentity: jest.fn(),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { getIdentity: jest.fn(), getIdentityByHandle: jest.fn() },
}));
jest.mock("@/lib/chain-ptdh/gateway", () => ({
  ptdhGateway: { grantsByGiver: jest.fn(), grantsByHolder: jest.fn() },
}));

const findIdentity = findChainIdentity as jest.Mock;
const getIdentity = chainGateway.getIdentity as jest.Mock;
const byGiver = ptdhGateway.grantsByGiver as jest.Mock;
const byHolder = ptdhGateway.grantsByHolder as jest.Mock;

const ALICE: Hex = `0x${"0a".repeat(32)}`;
const BOB: Hex = `0x${"0b".repeat(32)}`;
const CAROL: Hex = `0x${"0c".repeat(32)}`;
const WALLET: Hex = `0x${"cd".repeat(20)}`;

const word = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

function grant(overrides: Partial<PtdhGrant>): PtdhGrant {
  return {
    grantId: word(1),
    index: 0,
    grantor: ALICE,
    grantee: { kind: "identity", principalId: BOB, wallet: null },
    status: "active",
    amount: "100",
    held: "0",
    used: { rep: "0", nic: "0", waveRep: "0" },
    endDay: 20_800,
    settleDay: 0,
    cutDay: 0,
    votesEnded: false,
    scope: {} as PtdhGrant["scope"],
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("readRecipient", () => {
  it("requires the exact handle on grants and ratings", async () => {
    const lookup = chainGateway.getIdentityByHandle as jest.Mock;
    const regular = { handle: "northlight", principalId: ALICE };
    const testOwner = { handle: "t-northlight", principalId: BOB };
    const named = { kind: "handle", handle: testOwner.handle } as const;
    lookup.mockResolvedValueOnce(testOwner).mockResolvedValueOnce(regular);
    await expect(readRecipient(named)).resolves.toEqual({
      kind: "identity",
      identity: testOwner,
    });
    expect(lookup).toHaveBeenCalledWith("t-northlight", undefined);
    await expect(readRecipient(named)).resolves.toEqual({ kind: "mismatch" });
    lookup.mockResolvedValueOnce(testOwner);
    await expect(
      readRecipient({ kind: "handle", handle: regular.handle })
    ).resolves.toEqual({ kind: "mismatch" });
    lookup.mockResolvedValueOnce(null);
    await expect(readRecipient(named)).resolves.toEqual({
      kind: "noHandle",
      handle: testOwner.handle,
    });
    expect(lookup).toHaveBeenCalledTimes(4);
  });
});

describe("readProxyTdh", () => {
  it("reads nothing more for a profile with no chain identity", async () => {
    findIdentity.mockResolvedValue(null);
    await expect(readProxyTdh({ handle: "nobody" })).resolves.toEqual({
      principalId: null,
      gave: [],
      holds: [],
      handles: {},
    });
    expect(byGiver).not.toHaveBeenCalled();
    expect(byHolder).not.toHaveBeenCalled();
  });

  it("reads what the identity granted and what it and each wallet hold", async () => {
    findIdentity.mockResolvedValue({ principalId: ALICE, wallets: [WALLET] });
    const older = grant({ grantId: word(1), index: 0 });
    const newer = grant({
      grantId: word(2),
      index: 1,
      grantee: { kind: "wallet", principalId: null, wallet: WALLET },
    });
    byGiver.mockResolvedValue([older, newer]);
    const fromCarol = grant({
      grantId: word(3),
      grantor: CAROL,
      grantee: { kind: "identity", principalId: ALICE, wallet: null },
      endDay: 20_700,
    });
    const toWallet = grant({
      grantId: word(4),
      grantor: BOB,
      grantee: { kind: "wallet", principalId: null, wallet: WALLET },
      endDay: 20_900,
    });
    byHolder.mockImplementation(async (holder: Hex) =>
      holder === ALICE ? [fromCarol] : [toWallet]
    );
    getIdentity.mockImplementation(async (id: Hex) =>
      id === BOB ? { handle: "bob" } : { handle: null }
    );

    const lists = await readProxyTdh({ handle: "alice" });

    expect(byGiver).toHaveBeenCalledWith(ALICE, undefined);
    expect(byHolder).toHaveBeenCalledWith(ALICE, undefined);
    expect(byHolder).toHaveBeenCalledWith(WALLET, undefined);
    expect(lists.principalId).toBe(ALICE);
    expect(lists.gave).toEqual([newer, older]);
    expect(lists.holds).toEqual([toWallet, fromCarol]);
    expect(lists.handles).toEqual({ [BOB]: "bob" });
    expect(getIdentity).toHaveBeenCalledTimes(2);
  });

  it("refreshes grants without rereading each name", async () => {
    const client = new QueryClient();
    const target = { handle: "alice", wallets: [] };
    const first = grant({});
    const updated = { ...first, amount: "50" };
    const read = () => readProxyTdh(target, undefined, client);
    findIdentity.mockResolvedValue({ principalId: ALICE, wallets: [] });
    byHolder.mockResolvedValue([]);
    byGiver
      .mockResolvedValueOnce([first])
      .mockResolvedValueOnce([updated])
      .mockResolvedValueOnce([])
      .mockResolvedValue([first]);
    getIdentity
      .mockResolvedValueOnce({ handle: "bob" })
      .mockResolvedValue(null);
    jest.useFakeTimers();
    try {
      expect((await read()).handles).toEqual({ [BOB]: "bob" });
      expect(findIdentity).toHaveBeenCalledWith(target, undefined, "head");
      expect((await read()).gave).toEqual([updated]);
      expect((await read()).handles).toEqual({});
      expect((await read()).gave).toEqual([first]);
      expect(getIdentity).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(30_000);
      expect((await read()).handles).toEqual({});
      expect(getIdentity).toHaveBeenCalledTimes(2);
    } finally {
      client.clear();
      jest.useRealTimers();
    }
  });

  it("lists a grant held twice once", async () => {
    findIdentity.mockResolvedValue({ principalId: ALICE, wallets: [WALLET] });
    byGiver.mockResolvedValue([]);
    const held = grant({
      grantor: BOB,
      grantee: { kind: "identity", principalId: ALICE, wallet: null },
    });
    byHolder.mockResolvedValue([held]);
    getIdentity.mockResolvedValue(null);

    const lists = await readProxyTdh({ handle: "alice" });
    expect(lists.holds).toEqual([held]);
  });

  it("keeps the lists when a name fails to read, and names the rest", async () => {
    findIdentity.mockResolvedValue({ principalId: ALICE, wallets: [] });
    const toBob = grant({ grantId: word(1), index: 0 });
    const toCarol = grant({
      grantId: word(2),
      index: 1,
      grantee: { kind: "identity", principalId: CAROL, wallet: null },
    });
    byGiver.mockResolvedValue([toBob, toCarol]);
    byHolder.mockResolvedValue([]);
    getIdentity.mockImplementation(async (id: Hex) => {
      if (id === CAROL) {
        throw new Error("The 6529 Network gateway did not answer.");
      }
      return { handle: "bob" };
    });

    const lists = await readProxyTdh({ handle: "alice" });
    expect(lists.gave).toEqual([toCarol, toBob]);
    expect(lists.handles).toEqual({ [BOB]: "bob" });
  });
});
