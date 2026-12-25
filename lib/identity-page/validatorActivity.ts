import type { Hex } from "viem";
import { z } from "zod";
import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import { expectedNetworkId } from "@/lib/chain-identity/operation";

export const UTC_DAY = 86400000;
const id = z
  .string()
  .regex(/^0x(?!0{64}$)[a-f0-9]{64}$/i)
  .transform((v) => v.toLowerCase() as Hex);
const wallet = z
  .string()
  .regex(/^0x[a-f0-9]{40}$/i)
  .transform((v) => v.toLowerCase() as Hex);
const day = z.number().int().min(1).max(99999999);
const amount = z.string().regex(/^\d{1,78}$/);
const stamp = z.object({
  network: id,
  height: z.number().int().positive().safe(),
  time: z.number().int().positive().max(8640000000000000),
});
const key = z.object({
  keyId: id,
  code: z
    .string()
    .regex(/^[a-f0-9]{8}$/i)
    .toLowerCase(),
  status: z.enum(["named", "dropped", "other"]),
});
const account = z.object({
  runs: z.boolean(),
  keys: z.array(
    key.extend({
      share: z.number().int().min(0).max(10000),
      namedDay: day.nullable(),
      awards: z
        .object({
          lastAmount: amount,
          vesting: amount,
          lastDay: day,
          settledDay: day,
        })
        .nullable(),
    })
  ),
});
const snapshot = z.object({
  read: stamp,
  data: z.object({
    principalId: id,
    count: z.number().int().nonnegative(),
    wallets: z.array(account.extend({ wallet })),
    identityAccount: account.extend({ account: id }).nullable(),
    standsFor: z.object({ wallet: wallet.nullable(), account: id }).nullable(),
  }),
});

function check(valid: boolean): asserts valid {
  if (!valid) throw new Error("Inconsistent validator record");
}

const head = z.object({
  read: stamp.extend({
    at: z.literal("head"),
    headHeight: z.number().int().positive().safe(),
    root: id,
  }),
});

export async function readValidators(
  principal: Hex,
  signal?: AbortSignal,
  at?: "head"
) {
  const response = await chainGateway.getIdentityValidators(
    principal,
    signal,
    at
  );
  if (at === "head") {
    const { read } = head.parse(response);
    check(read.height === read.headHeight);
  }
  const { read, data } = snapshot.parse(response);
  const expected = expectedNetworkId();
  check(
    data.principalId === principal && (!expected || expected === read.network)
  );
  const own = data.identityAccount;
  if (own) check(own.account === principal);
  const accounts = [
    ...data.wallets,
    ...(own ? [{ ...own, wallet: null }] : []),
  ];
  const keys = accounts.flatMap((a) =>
    a.keys.map((k) => ({
      ...k,
      wallet: a.wallet,
      running: a.runs && k.status === "named",
    }))
  );
  check(new Set(keys.map((k) => k.keyId)).size === keys.length);
  check(keys.filter((k) => k.running).length === data.count);
  const seat = data.standsFor;
  if (seat)
    check(
      seat.wallet
        ? data.wallets.some((a) => a.wallet === seat.wallet)
        : seat.account === principal
    );
  return { principal, read, day: Math.floor(read.time / UTC_DAY), keys, seat };
}
export type ValidatorSnapshot = Awaited<ReturnType<typeof readValidators>>;
export type ValidatorKey = ValidatorSnapshot["keys"][number];

export function validatorRouteMissing(error: unknown) {
  return (
    error instanceof ChainGatewayError &&
    error.status === 404 &&
    error.code === "not_found"
  );
}

export function validatorSummary(record: ValidatorSnapshot) {
  const validators = record.keys
    .filter((entry) => entry.running)
    .map((entry) => ({
      keyId: entry.keyId,
      wallet: entry.wallet,
      code: entry.code,
      sharePercent: entry.share / 100,
      sinceMs: entry.namedDay === null ? null : entry.namedDay * UTC_DAY,
    }));
  // A seat represents the identity. Attribute the count to that wallet
  // only if every running key belongs to it.
  const seat = record.seat?.wallet;
  const standsFor =
    seat && validators.every((entry) => entry.wallet === seat) ? seat : null;
  return {
    validators,
    standsFor,
    principal: record.principal,
    seat: record.seat,
  };
}

const range = z.object({ from: day, to: day });
const days = z.object({
  read: stamp,
  data: range.extend({
    principalId: id,
    held: range.nullable(),
    gaps: z.array(day).max(64),
    keys: z.array(
      key.extend({
        wallet: wallet.optional(),
        account: id.optional(),
        listed: z.number().int().min(0).max(64),
        signed: z.array(day).max(64),
        missed: z.array(day).max(64),
      })
    ),
  }),
});

function validateCoverage(data: z.infer<typeof days>["data"]) {
  const { from, to, held, gaps } = data;
  check(from <= to && to - from < 64);
  if (!held) {
    check(!gaps.length);
    return new Set<number>();
  }
  check(held.from >= from && held.to <= to && held.from <= held.to);
  const covered = new Set<number>();
  for (let d = held.from; d <= held.to; d++) covered.add(d);
  for (const d of gaps)
    check(d !== held.from && d !== held.to && covered.delete(d));
  return covered;
}

// Only the gateway's closed award days count. A gap or a day spent off
// the list says nothing about whether a key missed a signature.
export async function readValidatorDays(
  record: ValidatorSnapshot,
  signal?: AbortSignal
) {
  const { read, data } = days.parse(
    await chainGateway.getValidatorDays(record.principal, signal)
  );
  check(
    read.network === record.read.network &&
      data.principalId === record.principal
  );
  const covered = validateCoverage(data);
  const byId = new Map(record.keys.map((k) => [k.keyId, k]));
  const rows = data.keys.map((row) => {
    const k = byId.get(row.keyId);
    check(
      !!k &&
        k.code === row.code &&
        k.status === row.status &&
        byId.delete(row.keyId)
    );
    check(
      k.wallet
        ? row.wallet === k.wallet && !row.account
        : row.account === record.principal && !row.wallet
    );
    const listed = [...row.signed, ...row.missed];
    check(
      listed.length === row.listed &&
        new Set(listed).size === row.listed &&
        listed.every((d) => covered.has(d))
    );
    return row;
  });
  check(byId.size === 0);
  return { ...data, keys: rows, covered: covered.size };
}

const roster = z.object({
  read: stamp,
  data: z.object({
    day,
    rosterRoot: id,
    keys: z.number().int().nonnegative(),
    kept: z.boolean(),
    rows: z
      .array(
        z.object({
          keyId: id,
          principalId: id.nullable(),
          code: key.shape.code,
        })
      )
      .max(1),
  }),
});

// The roster is sorted by the full key ID. A one-row exclusive seek
// avoids downloading everyone else's records to check one identity.
async function rosterEntry(
  record: ValidatorSnapshot,
  k: ValidatorKey,
  signal?: AbortSignal
) {
  const { read, principal } = record;
  const before = BigInt(k.keyId) - 1n;
  const after: Hex = `0x${before.toString(16).padStart(64, "0")}`;
  const result = roster.parse(
    await chainGateway.getDayRoster(record.day, read.height, after, signal)
  );
  const { data } = result;
  check(
    result.read.network === read.network &&
      result.read.height === read.height &&
      data.day === record.day
  );
  const row = data.rows[0];
  if (row) check(row.keyId >= k.keyId);
  const onList = row?.keyId === k.keyId && row.principalId === principal;
  if (onList) check(row.code === k.code);
  return {
    root: data.rosterRoot,
    kept: data.kept,
    code: onList ? k.code : null,
  };
}

export async function readDayRoster(
  record: ValidatorSnapshot,
  signal?: AbortSignal
) {
  const keys = record.keys;
  // Check one first. Older gateways then need just one unsupported read.
  const first = keys[0];
  check(!!first);
  const initial = await rosterEntry(record, first, signal);
  const codes = initial.code ? [initial.code] : [];
  for (let index = 1; index < keys.length; index += 4) {
    const rows = await Promise.all(
      keys.slice(index, index + 4).map((k) => rosterEntry(record, k, signal))
    );
    for (const row of rows) {
      check(initial.root === row.root && row.kept === initial.kept);
      if (row.code) codes.push(row.code);
    }
  }
  return { day: record.day, kept: initial.kept, codes };
}

export function unsupported(error: unknown) {
  return (
    error instanceof ChainGatewayError &&
    error.status === 404 &&
    ["not_found", "no_day"].includes(error.code)
  );
}
