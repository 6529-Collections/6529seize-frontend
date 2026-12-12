/**
 * @jest-environment node
 */
import {
  DEFAULT_POLICY,
  LOCK_SIGNER_CASES,
  LOCK_STEPS,
  WHO,
  type LockRecordVector,
  type LockStep,
} from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import { LOCK_ACTION, POLICY_SET_2 } from "@/lib/chain/codec/walletOps";
import {
  lockAt,
  lockFacts,
  lockWaitUntil,
  walletLockGuard,
  walletLockProblem,
} from "@/lib/chain-transactions/wallet/lock";
import {
  meets,
  meetsMinimal,
  RULE_CLASS,
  signerSet,
  stopClass,
} from "@/lib/chain-transactions/wallet/policyRules";
import type {
  WalletPolicyRead,
  WalletRulesRead,
} from "@/lib/chain-transactions/wallet/walletRules";

/**
 * WALLET_LOCK as the page judges it before any draft, against the
 * validator's vectors for the default rules: P (an everyday wallet), B (a
 * recovery wallet) and R (a recovery contact). Each step's lock is judged
 * from the record the steps before it left, read at that record's time.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

/** The chain's result codes, by the names the page gives them. */
const CODES: Readonly<Record<string, string>> = {
  SIGNER_THRESHOLD: "0x0212",
  KEY_NOT_BOUND: "0x0205",
  SIGNATURE_LIST: "0x010f",
  LOCK_REFUSED: "0x0218",
};

const outcome = (problem: string | null): string =>
  problem === null ? "admitted" : (CODES[problem] ?? problem);

function defaultPolicy(): WalletPolicyRead {
  const body = decodeCe(POLICY_SET_2.body, hexBytes(DEFAULT_POLICY.bytes));
  return {
    members: body.members.map((m, index) => ({
      index,
      kind: m.kind,
      address: `0x${m.id.slice(26)}`,
    })),
    nodes: body.nodes.map((n) => ({
      class: n.class,
      op: n.op,
      inputs: [...n.inputs],
      arg: n.arg,
    })),
    dailyLimit: body.dailyLimit,
    recoveryDelayDays: body.recoveryDelayDays,
    soloStop: null,
  };
}

const POLICY = defaultPolicy();
const NOTHING: LockRecordVector = { lock: null, cooldown: [], pending: null };

/** A step's record as GET /v1/wallets/{wallet} would serve it at `timeMs`. */
function readOf(record: LockRecordVector, timeMs: number): WalletRulesRead {
  const { lock, cooldown, pending } = record;
  return {
    wallet: WHO.P,
    timeMs,
    balance: 0n,
    policy: POLICY,
    lock:
      lock === null
        ? null
        : {
            locker: WHO[lock[0]],
            confirmed: lock[1] === 1,
            sinceMs: lock[2],
            lapseAtMs: lock[1] === 1 ? null : lock[3],
          },
    cooldown: cooldown.map(([who, untilMs]) => ({ member: WHO[who], untilMs })),
    pending:
      pending === null
        ? null
        : { kind: "recovery", appliesAtMs: pending[1], policy: POLICY },
    lastSoloStopMs: 0,
    soloStopAgainAtMs: null,
  };
}

/** Each step with the record and time the steps before it left. */
const STEPS = LOCK_STEPS.reduce<
  { step: LockStep; before: LockRecordVector; at: number }[]
>((list, step) => {
  const last = list.at(-1);
  const before =
    last === undefined
      ? { record: NOTHING, at: 0 }
      : {
          record: last.step.record ?? last.before,
          at: last.step.record === undefined ? last.at : last.step.t,
        };
  return [...list, { step, before: before.record, at: before.at }];
}, []);

const signersOf = (by: NonNullable<LockStep["by"]>): string[] =>
  by === "P with MONEY" ? [WHO.P, WHO.B] : [WHO[by]];

describe("the default rules", () => {
  const set = (...who: ("P" | "B" | "R")[]) => {
    const read = signerSet(
      POLICY.members,
      who.map((w) => WHO[w]),
      true
    );
    if (!read.ok) {
      throw new Error(read.problem);
    }
    return read.set;
  };

  it("pay with P alone every day, and with P and B together as the minimal set", () => {
    expect(meets(POLICY.nodes, RULE_CLASS.EVERYDAY, set("P"))).toBe(true);
    expect(meetsMinimal(POLICY.nodes, RULE_CLASS.MONEY, set("P", "B"))).toBe(
      true
    );
    expect(meets(POLICY.nodes, RULE_CLASS.MONEY, set("P", "B", "R"))).toBe(
      true
    );
    expect(
      meetsMinimal(POLICY.nodes, RULE_CLASS.MONEY, set("P", "B", "R"))
    ).toBe(false);
    expect(meets(POLICY.nodes, RULE_CLASS.MONEY, set("B", "R"))).toBe(false);
    expect(stopClass(POLICY.nodes)).toBe(RULE_CLASS.STOP);
  });

  it("let a recovery contact sign only where helpers may", () => {
    expect(signerSet(POLICY.members, [WHO.P, WHO.R], false)).toEqual({
      ok: false,
      problem: "KEY_NOT_BOUND",
      signer: WHO.R,
    });
    expect(signerSet(POLICY.members, [WHO.R], true)).toMatchObject({
      ok: true,
      helpers: true,
    });
  });
});

describe("who may lock or unlock", () => {
  const lockedByR = readOf(
    {
      lock: ["R", 0, 1_000, 1_000 + 7 * 86_400_000],
      cooldown: [],
      pending: null,
    },
    1_000
  );

  it.each(LOCK_SIGNER_CASES.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    const unlock = c.operation === "unlock";
    // An unlock is judged over a lock R made, so only its signers decide.
    const problem = walletLockProblem({
      action: unlock ? LOCK_ACTION.UNLOCK : LOCK_ACTION.LOCK,
      rules: unlock ? lockedByR : readOf(NOTHING, 1_000),
      signers: c.signers.map((w) => WHO[w]),
      nowMs: 2_000,
    });
    expect(outcome(problem)).toBe(c.expect);
  });

  it("refuses a non-member, a member signing twice, and a wallet with no rules", () => {
    const rules = readOf(NOTHING, 1_000);
    const lock = (signers: string[], over: WalletRulesRead | null = rules) =>
      walletLockProblem({
        action: LOCK_ACTION.LOCK,
        rules: over,
        signers,
        nowMs: 2_000,
      });
    expect(outcome(lock([WHO.P, WHO.X]))).toBe("0x0205");
    expect(outcome(lock([WHO.P, WHO.P]))).toBe("0x010f");
    expect(outcome(lock([WHO.P], null))).toBe("0x0212");
  });
});

describe("the lock over time", () => {
  it.each(STEPS.map((s) => [s.step.id, s] as const))(
    "%s",
    (_id, { step, before, at }) => {
      const rules = readOf(before, at);
      if (step.action !== undefined && step.by !== undefined) {
        const problem = walletLockProblem({
          action:
            step.action === "LOCK" ? LOCK_ACTION.LOCK : LOCK_ACTION.UNLOCK,
          rules,
          signers: signersOf(step.by),
          nowMs: step.t,
        });
        expect(outcome(problem)).toBe(step.expect);
      }
      if (step.record === undefined) {
        const state = lockAt(rules, step.t);
        if (step.live !== undefined) {
          expect(state.lock !== null).toBe(step.live);
        }
        if (step.rOnCooldown !== undefined) {
          expect(lockWaitUntil(state, WHO.R) !== null).toBe(step.rOnCooldown);
        }
      } else if (step.live !== undefined) {
        expect(lockAt(readOf(step.record, step.t), step.t).lock !== null).toBe(
          step.live
        );
      }
    }
  );

  it("starts a lapsed locker's wait at the lapse, not at the read", () => {
    const read = readOf(
      { lock: ["B", 0, 0, 9 * 86_400_000], cooldown: [], pending: null },
      0
    );
    const state = lockAt(read, 10 * 86_400_000);
    expect(state.lock).toBeNull();
    expect(lockWaitUntil(state, WHO.B)).toBe(16 * 86_400_000);
  });
});

describe("what the page says", () => {
  it("refuses in the record's words, or says who can lock", () => {
    const say = walletLockGuard({
      action: LOCK_ACTION.UNLOCK,
      rules: readOf(NOTHING, 1_000),
      signers: [WHO.P, WHO.B],
      nowMs: 2_000,
    });
    expect(say).toEqual({
      tone: "bad",
      key: "transactions.records.WALLET_LOCK.refused.LOCK_REFUSED",
    });
    for (const [signers, key] of [
      [[WHO.B, WHO.R], "transactions.do.lock.signers"],
      [[WHO.X], "transactions.records.refused.KEY_NOT_BOUND"],
      [[WHO.R, WHO.R], "transactions.do.member.signedTwice"],
    ] as const) {
      const line = walletLockGuard({
        action: LOCK_ACTION.LOCK,
        rules: readOf(NOTHING, 1_000),
        signers,
        nowMs: 2_000,
      });
      expect(line).toEqual({ tone: "bad", key });
      expect(messages[key]).toBeDefined();
    }
    const noRules = walletLockGuard({
      action: LOCK_ACTION.LOCK,
      rules: null,
      signers: [WHO.R],
      nowMs: 2_000,
    });
    expect(noRules).toEqual({
      tone: "bad",
      key: "transactions.do.lock.noRules",
    });
    expect(messages["transactions.do.lock.noRules"]).toBeDefined();
    expect(
      walletLockGuard({
        action: LOCK_ACTION.LOCK,
        rules: readOf(NOTHING, 1_000),
        signers: [WHO.R],
        nowMs: 2_000,
      })
    ).toBeNull();
  });

  it("says who locked, until when, and who waits", () => {
    const day = 86_400_000;
    const read = readOf(
      {
        lock: ["R", 0, 1764720000000, 1764720000000 + 7 * day],
        cooldown: [["B", 1764720000000 + 3 * day]],
        pending: null,
      },
      1764720000000
    );
    const lines = lockFacts("en-US", read, 1764720000000 + day);
    expect(lines.map((l) => l.key)).toEqual([
      "transactions.do.lock.state.one",
      "transactions.do.lock.waits",
    ]);
    expect(lines[0]?.values?.["member"]).toBe(
      "Recovery contact 0x59b0f1…a1419f"
    );
    expect(lines[1]?.values?.["member"]).toBe("Wallet 0xfa1967…76aa97");
    for (const line of lines) {
      expect(messages[line.key]).toBeDefined();
    }
  });

  it("says a waiting recovery holds the lock, and a confirmed lock stays", () => {
    const held = readOf(
      {
        lock: ["R", 0, 1770768000000, 1771372800000],
        cooldown: [],
        pending: [2, 1772064000000],
      },
      1770854400000
    );
    expect(lockFacts("en-US", held, 1771632000000).map((l) => l.key)).toEqual([
      "transactions.do.lock.state.held",
    ]);
    const firm = readOf(
      { lock: ["P", 1, 1765670400000, 0], cooldown: [], pending: null },
      1765670400000
    );
    expect(lockFacts("en-US", firm, 1769904000000).map((l) => l.key)).toEqual([
      "transactions.do.lock.state.confirmed",
    ]);
    expect(lockFacts("en-US", readOf(NOTHING, 0), 1).map((l) => l.key)).toEqual(
      ["transactions.do.lock.state.none"]
    );
  });
});
