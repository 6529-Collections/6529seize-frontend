/**
 * @jest-environment node
 */
// Made-up wallets and figures: test data only.
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  readWalletRulesOf,
  walletRulesOf,
} from "@/lib/chain-transactions/wallet/walletRules";

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGatewayGet: jest.fn(),
}));

const mockGet = chainGatewayGet as jest.MockedFunction<typeof chainGatewayGet>;

/**
 * A wallet's own rules as GET /v1/wallets/{wallet} serves them (chain-api
 * `wallets.rs`): read whole, or not at all.
 */

const P = `0x${"a1".repeat(20)}`;
const B = `0x${"b2".repeat(20)}`;
const R = `0x${"c3".repeat(20)}`;
const word = (address: string) => `0x${"00".repeat(12)}${address.slice(2)}`;
/** An address as a checksummed one may write it: in upper case. */
const upper = (address: string) => `0x${address.slice(2).toUpperCase()}`;

const policy = {
  version: 2,
  members: [
    { index: 0, kind: 1, kindName: "wallet", id: word(P), address: P },
    { index: 1, kind: 1, kindName: "wallet", id: word(B), address: upper(B) },
    { index: 2, kind: 3, kindName: "helper", id: word(R), address: R },
  ],
  nodes: [
    { class: 1, op: 1, inputs: [], arg: "0x00" },
    { class: 1, op: 1, inputs: [], arg: "0x01" },
    { class: 1, op: 2, inputs: [0, 1], arg: "0x" },
  ],
  rules: { money: { op: "all" } },
  dailyLimit: "100000000000000000000",
  recoveryDelayDays: 7,
  soloStop: null,
};

const answer = {
  wallet: P,
  balance: "5000000000000000000",
  timeMs: 1_800_000_000_000,
  policy,
  seq: 4,
  lock: {
    locker: R,
    confirmed: 0,
    sinceMs: 1_799_000_000_000,
    lapseAtMs: 1_799_604_800_000,
    live: true,
    heldByRecovery: false,
  },
  lockCooldown: [{ member: B, untilMs: 1_800_100_000_000 }],
  pending: null,
  everyday: { usedNow: "0" },
  lastSoloStopMs: 0,
  soloStopAgainAtMs: null,
};

describe("a wallet's own rules", () => {
  it("reads the answer whole, addresses in lower case", () => {
    const read = walletRulesOf(answer);
    expect(
      read?.policy.members.map((m) => [m.index, m.kind, m.address])
    ).toEqual([
      [0, 1, P],
      [1, 1, B],
      [2, 3, R],
    ]);
    expect(read?.policy.dailyLimit).toBe(100n * 10n ** 18n);
    expect(read?.lock).toEqual({
      locker: R,
      confirmed: false,
      sinceMs: 1_799_000_000_000,
      lapseAtMs: 1_799_604_800_000,
    });
    expect(read?.cooldown).toEqual([{ member: B, untilMs: 1_800_100_000_000 }]);
    expect(read?.balance).toBe(5n * 10n ** 18n);
  });

  it("reads a confirmed lock, which never lapses, and a waiting recovery", () => {
    const read = walletRulesOf({
      ...answer,
      lock: {
        locker: P,
        confirmed: 1,
        sinceMs: 1,
        lapseAtMs: null,
        live: true,
      },
      pending: { kind: "recovery", appliesAtMs: 1_800_500_000_000, policy },
    });
    expect(read?.lock).toEqual({
      locker: P,
      confirmed: true,
      sinceMs: 1,
      lapseAtMs: null,
    });
    expect(read?.pending?.kind).toBe("recovery");
  });

  it.each([
    [
      "members out of order",
      {
        ...answer,
        policy: { ...policy, members: [...policy.members].reverse() },
      },
    ],
    [
      "a node's argument that isn't bytes",
      {
        ...answer,
        policy: {
          ...policy,
          nodes: [{ class: 1, op: 1, inputs: [], arg: "0x0" }],
        },
      },
    ],
    [
      "an unconfirmed lock with no lapse",
      { ...answer, lock: { ...answer.lock, lapseAtMs: null } },
    ],
    [
      "a confirmed lock with a lapse",
      { ...answer, lock: { ...answer.lock, confirmed: 1 } },
    ],
    [
      "a locker that isn't an address",
      { ...answer, lock: { ...answer.lock, locker: "R" } },
    ],
    [
      "a wait that doesn't read",
      { ...answer, lockCooldown: [{ member: B, untilMs: -1 }] },
    ],
    [
      "a change of an unknown kind",
      { ...answer, pending: { kind: "later", appliesAtMs: 1, policy } },
    ],
    ["a balance that isn't whole", { ...answer, balance: "1.5" }],
  ])("reads nothing from %s", (_name, data) => {
    expect(walletRulesOf(data)).toBeNull();
  });

  it("reads null for a wallet without rules, and unknown when the node can't answer", async () => {
    mockGet.mockResolvedValueOnce(null);
    await expect(readWalletRulesOf(upper(P))).resolves.toBeNull();
    expect(mockGet).toHaveBeenLastCalledWith(`/v1/wallets/${P}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
    mockGet.mockRejectedValueOnce(new Error("down"));
    await expect(readWalletRulesOf(P)).resolves.toBe("unknown");
    mockGet.mockResolvedValueOnce({ ...answer, policy: null });
    await expect(readWalletRulesOf(P)).resolves.toBe("unknown");
  });
});
