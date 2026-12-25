import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import {
  readValidators,
  readDayRoster,
  readValidatorDays,
  validatorSummary,
  validatorRouteMissing,
} from "@/lib/identity-page/validatorActivity";
jest.mock("@/lib/chain-identity/operation", () => ({
  expectedNetworkId: () => "0x" + "aa".repeat(32),
}));
const word = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as const;
const principal = word(101);
const wallet = "0x" + "ca".repeat(20);
const read = {
  network: "0x" + "aa".repeat(32),
  height: 700,
  time: 1797405120000,
};
const key = {
  keyId: word(1),
  code: "1abc0001",
  status: "named",
  share: 10000,
  namedDay: 20789,
  awards: null,
};
const data = {
  principalId: principal,
  standsFor: null,
  count: 1,
  wallets: [{ wallet, runs: true, keys: [key] }],
  identityAccount: null,
};
const history = {
  principalId: principal,
  from: 20798,
  to: 20802,
  held: { from: 20799, to: 20802 },
  gaps: [20800],
  keys: [{ ...key, wallet, listed: 2, signed: [20799], missed: [20802] }],
};
const list = {
  day: 20803,
  rosterRoot: word(7),
  kept: false,
  keys: 5,
  rows: [{ ...key, principalId: principal }],
};
const get = jest.spyOn(chainGateway, "getIdentityValidators");
const days = jest.spyOn(chainGateway, "getValidatorDays");
const roster = jest.spyOn(chainGateway, "getDayRoster");
beforeEach(() => {
  get.mockReset().mockResolvedValue({ read, data });
  days.mockReset().mockResolvedValue({ read, data: history });
  roster.mockReset().mockResolvedValue({ read, data: list });
});
it("keeps dropped keys and identity-account awards separate from the count of running keys", async () => {
  const dropped = { ...key, status: "dropped", keyId: word(2), namedDay: null };
  get.mockResolvedValue({
    read,
    data: {
      ...data,
      identityAccount: { account: principal, runs: false, keys: [dropped] },
    },
  });
  const record = await readValidators(principal);
  expect(record.keys.map((k) => [k.wallet, k.running])).toEqual([
    [wallet, true],
    [null, false],
  ]);
  expect(record.day).toBe(20803);
});
it("seeks one exact full key ID, even with leading zeroes and colliding short codes", async () => {
  const record = await readValidators(principal);
  expect((await readDayRoster(record)).codes).toEqual([key.code]);
  expect(roster).toHaveBeenCalledWith(20803, 700, word(0), undefined);
  roster.mockResolvedValue({
    read,
    data: {
      ...list,
      rows: [{ ...key, keyId: word(3), principalId: principal }],
    },
  });
  expect((await readDayRoster(record)).codes).toEqual([]);
  roster.mockResolvedValue({
    read,
    data: { ...list, rows: [{ ...key, principalId: word(5) }] },
  });
  expect((await readDayRoster(record)).codes).toEqual([]);
});
it("rejects a changed height, day or network and a response for another identity", async () => {
  const record = await readValidators(principal);
  roster.mockResolvedValue({ read: { ...read, height: 701 }, data: list });
  await expect(readDayRoster(record)).rejects.toThrow();
  roster.mockResolvedValue({ read, data: { ...list, day: 20804 } });
  await expect(readDayRoster(record)).rejects.toThrow();
  get.mockResolvedValue({ read: { ...read, network: word(2) }, data });
  await expect(readValidators(principal)).rejects.toThrow();
  get.mockResolvedValue({ read, data });
  await expect(readValidators(word(98))).rejects.toThrow();
  days.mockResolvedValue({ read, data: { ...history, principalId: word(99) } });
  await expect(readValidatorDays(record)).rejects.toThrow();
});
it("does not count unlisted or unavailable days as missed", async () => {
  const record = await readValidators(principal);
  const result = await readValidatorDays(record);
  expect(result.covered).toBe(3);
  expect(result.keys[0]?.missed).toEqual([20802]);
  days.mockResolvedValue({
    read,
    data: {
      ...history,
      held: null,
      gaps: [],
      keys: [{ ...history.keys[0], listed: 0, signed: [], missed: [] }],
    },
  });
  expect((await readValidatorDays(record)).covered).toBe(0);
});
it.each([
  { signed: [20800] },
  { missed: [20799] },
  { missed: [20803] },
  { listed: 4 },
  { keyId: word(3) },
  { wallet: "0x" + "ba".repeat(20) },
  { status: "dropped" },
])("rejects inconsistent key days %j", async (change) => {
  days.mockResolvedValue({
    read,
    data: { ...history, keys: [{ ...history.keys[0], ...change }] },
  });
  await expect(
    readValidatorDays(await readValidators(principal))
  ).rejects.toThrow();
});

it("rejects a malformed award rather than substituting a zero amount", async () => {
  get.mockResolvedValue({
    read,
    data: {
      ...data,
      wallets: [
        {
          wallet,
          runs: true,
          keys: [
            {
              ...key,
              awards: {
                lastDay: 20803,
                settledDay: 20802,
                lastAmount: "-20",
                vesting: "100",
              },
            },
          ],
        },
      ],
    },
  });
  await expect(readValidators(principal)).rejects.toThrow();
});
it("requires consistent roster roots and does not treat a missing record as an empty list", async () => {
  const second = { ...key, keyId: word(2) };
  get.mockResolvedValue({
    read,
    data: {
      ...data,
      count: 2,
      wallets: [{ wallet, runs: true, keys: [key, second] }],
    },
  });
  roster.mockResolvedValueOnce({ read, data: list }).mockResolvedValueOnce({
    read,
    data: {
      ...list,
      rosterRoot: word(8),
      rows: [{ ...second, principalId: principal }],
    },
  });
  const record = await readValidators(principal);
  await expect(readDayRoster(record)).rejects.toThrow();
  roster.mockRejectedValueOnce(new Error("No day"));
  await expect(readDayRoster(record)).rejects.toThrow("No day");
  expect(roster).toHaveBeenCalledTimes(3);
});

it("only falls back for an unsupported route", () => {
  const error = (code: string) => new ChainGatewayError(404, code, code);
  expect(validatorRouteMissing(error("not_found"))).toBe(true);
  expect(validatorRouteMissing(error("no_identity"))).toBe(false);
  expect(validatorRouteMissing(new Error("offline"))).toBe(false);
});

it("counts an identity key once without assigning it to a wallet", async () => {
  const account = { account: principal, runs: true, keys: [key] };
  const snapshot = {
    ...data,
    identityAccount: account,
    wallets: [],
    standsFor: { wallet: null, account: principal },
  };
  get.mockResolvedValue({ read, data: snapshot });
  const summary = validatorSummary(await readValidators(principal));
  expect(summary.standsFor).toBeNull();
  expect(summary.validators).toEqual([
    {
      keyId: key.keyId,
      wallet: null,
      code: key.code,
      sharePercent: 100,
      sinceMs: key.namedDay * 86400000,
    },
  ]);

  get.mockResolvedValue({
    read,
    data: {
      ...snapshot,
      count: 0,
      identityAccount: { ...account, runs: false },
    },
  });
  expect(validatorSummary(await readValidators(principal)).validators).toEqual(
    []
  );
});

it("counts distinct keys across accounts and rejects a repeated ID", async () => {
  const own = {
    account: principal,
    runs: true,
    keys: [{ ...key, keyId: word(2) }],
  };
  const both = {
    ...data,
    count: 2,
    identityAccount: own,
    standsFor: { wallet, account: word(3) },
  };
  get.mockResolvedValue({ read, data: both });
  const summary = validatorSummary(await readValidators(principal));
  expect(summary.validators.map((v) => v.wallet)).toEqual([wallet, null]);
  expect(summary.standsFor).toBeNull();
  get.mockResolvedValue({
    read,
    data: { ...both, identityAccount: { ...own, keys: [key] } },
  });
  await expect(readValidators(principal)).rejects.toThrow(
    "Inconsistent validator record"
  );
});

it("rejects a stale head before counting keys", async () => {
  const head = { ...read, at: "head", root: word(9), headHeight: 701 };
  get.mockResolvedValue({ read: head, data });
  await expect(readValidators(principal, undefined, "head")).rejects.toThrow(
    "Inconsistent validator record"
  );
});
