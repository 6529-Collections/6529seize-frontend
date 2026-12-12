/**
 * @jest-environment node
 */
import { WHO } from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import VECTORS from "@/__tests__/lib/chain-transactions/fixtures/walletPolicyVectors.json";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import type { PolicySet2Body } from "@/lib/chain/codec/walletOps";
import { POLICY_SET_2 } from "@/lib/chain/codec/walletOps";
import { policyReadOf } from "@/lib/chain-transactions/wallet/policyCheck";
import { RULE_CLASS } from "@/lib/chain-transactions/wallet/policyRules";
import {
  recoveryDelayMs,
  recoveryMembers,
  recoveryStartFacts,
  recoveryStartGuard,
  recoveryStartProblem,
  recoveryStartTiming,
  startersCheck,
  startersOf,
} from "@/lib/chain-transactions/wallet/recoveryStart";
import type {
  WalletPending,
  WalletPolicyRead,
  WalletRulesRead,
} from "@/lib/chain-transactions/wallet/walletRules";

/**
 * A recovery of a wallet with rules, as the page judges it before any
 * draft, against the validator's vectors: the starters rule and its waits
 * over each case's own rules (P an everyday wallet, B a recovery wallet,
 * R a recovery contact, and X a fourth wallet where there is one), and
 * the signers cases over the default rules.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const DAY = 86_400_000;
const T = 1_800_000_000_000;
/** The chain's `policyDelayMs`, as the vectors take it. */
const POLICY_DELAY_MS = 2 * DAY;

const policyOf = (bytes: string): PolicySet2Body =>
  decodeCe(POLICY_SET_2.body, hexBytes(bytes));

const DEFAULT = policyOf(VECTORS.policy.default);
const DEFAULT_READ = policyReadOf(DEFAULT);

/** The vectors' members by their place in the rules. */
const INDEX = { P: 0, B: 1, R: 2, X: 3 } as const;

const who = (names: readonly string[]): string[] =>
  names.map((name) => WHO[name as keyof typeof WHO]);

/** The chain's result codes, by the names the page gives them. */
const CODES: Readonly<Record<string, string>> = {
  STARTERS: "0x0212",
  NO_RULE: "0x0212",
  NOT_NAMED: "0x0212",
  NOT_MET: "0x0212",
  NOT_NEEDED: "0x0212",
  STOP_NEEDED: "0x0212",
  KEY_NOT_BOUND: "0x0205",
  SIGNATURE_LIST: "0x010F",
};

const outcome = (problem: string | null): string =>
  problem === null ? "admitted" : (CODES[problem] ?? problem);

/** The wallet's rules as GET /v1/wallets/{wallet} serves them. */
function rulesOf(
  policy: WalletPolicyRead,
  pending?: { kind: WalletPending["kind"]; appliesAtMs: number }
): WalletRulesRead {
  return {
    wallet: WHO.P,
    timeMs: 0,
    balance: 0n,
    policy,
    lock: null,
    cooldown: [],
    pending: pending === undefined ? null : { ...pending, policy },
    lastSoloStopMs: 0,
    soloStopAgainAtMs: null,
  };
}

const waiting = (kind: WalletPending["kind"]) => ({
  kind,
  appliesAtMs: T + DAY,
});

describe("who can start a recovery, and how long it waits", () => {
  it.each(VECTORS.recovery)("$id", (vector) => {
    const policy = policyReadOf(policyOf(vector.policy));
    expect(policy.members.map((member) => member.kind)).toEqual(vector.kinds);
    const set = vector.signers.reduce(
      (bits, name) => bits | (1 << INDEX[name as keyof typeof INDEX]),
      0
    );
    const check = startersCheck(policy, set);
    const got = check.ok
      ? {
          expect: "admitted",
          fast: check.delay === "fast",
          delayMs: recoveryDelayMs(policy, check.delay, POLICY_DELAY_MS),
        }
      : { expect: "0x0212" };
    const want =
      vector.expect === "admitted"
        ? { expect: "admitted", fast: vector.fast, delayMs: vector.delayMs }
        : { expect: vector.expect };
    expect(got).toEqual(want);
  });

  it.each(VECTORS.signers.filter((c) => c.operation === "recovery"))(
    "$id: $expect",
    (vector) => {
      const kind = vector.pending === 2 ? "recovery" : "weakening";
      const rules = rulesOf(
        DEFAULT_READ,
        vector.pending === undefined ? undefined : waiting(kind)
      );
      const signers = who(vector.signers);
      const problem = recoveryStartProblem({
        body: { ...DEFAULT, starters: vector.starters ?? 0 },
        rules,
        signers,
        nowMs: T,
      });
      const timing = recoveryStartTiming({
        rules,
        signers,
        nowMs: T,
        policyDelayMs: POLICY_DELAY_MS,
      });
      expect({
        result: outcome(problem),
        delayMs:
          problem === null && timing !== null
            ? timing.appliesAtMs - T
            : undefined,
      }).toEqual({ result: vector.expect, delayMs: vector.delayMs });
    }
  );
});

describe("a recovery's refusals, in the chain's order and in words", () => {
  const rules = rulesOf(DEFAULT_READ);
  const B = 1 << INDEX.B;
  const BR = B | (1 << INDEX.R);
  const vectorRules = (i: number) =>
    rulesOf(policyReadOf(policyOf(VECTORS.recovery[i]?.policy ?? "")));
  const noRecoveryRule = rulesOf({
    ...DEFAULT_READ,
    nodes: DEFAULT_READ.nodes.filter(
      (node) => node.class !== RULE_CLASS.RECOVERY
    ),
  });

  const cases: readonly {
    readonly name: string;
    readonly body?: Partial<PolicySet2Body>;
    readonly starters: number;
    readonly rules: WalletRulesRead | null;
    readonly signers: readonly string[];
    readonly problem: string | null;
    readonly key: string | null;
    readonly member?: RegExp;
  }[] = [
    {
      name: "new rules the chain doesn't take",
      body: { recoveryDelayDays: 1 },
      starters: B,
      rules,
      signers: ["B"],
      problem: "recoveryDelay",
      key: "transactions.do.rules.refused.recoveryDays",
    },
    {
      name: "no starters",
      starters: 0,
      rules,
      signers: ["B"],
      problem: "STARTERS",
      key: "transactions.do.recovery.starters",
    },
    {
      name: "a wallet with no rules",
      starters: B,
      rules: null,
      signers: ["B"],
      problem: "NO_RULE",
      key: "transactions.do.recovery.noRule",
    },
    {
      name: "a member who signs twice",
      starters: B,
      rules,
      signers: ["B", "B"],
      problem: "SIGNATURE_LIST",
      key: "transactions.do.member.signedTwice",
    },
    {
      name: "a signer who is no member",
      starters: B,
      rules,
      signers: ["X"],
      problem: "KEY_NOT_BOUND",
      key: "transactions.records.RECOVERY_START.refused.KEY_NOT_BOUND",
    },
    {
      name: "starters that aren't the signers",
      starters: BR,
      rules,
      signers: ["B"],
      problem: "STARTERS",
      key: "transactions.do.recovery.starters",
    },
    {
      name: "rules with no recovery rule",
      starters: B,
      rules: noRecoveryRule,
      signers: ["B"],
      problem: "NO_RULE",
      key: "transactions.do.recovery.noRule",
    },
    {
      name: "a starter the rule doesn't name",
      starters: 1 << INDEX.P,
      rules,
      signers: ["P"],
      problem: "NOT_NAMED",
      key: "transactions.do.recovery.notNamed",
      member: /^Wallet 0xf699be/,
    },
    {
      name: "starters who don't meet the rule (ALL of B and R, B alone)",
      starters: B,
      rules: vectorRules(1),
      signers: ["B"],
      problem: "NOT_MET",
      key: "transactions.do.recovery.notMet",
    },
    {
      name: "a starter who isn't needed (AT_LEAST 1 of P, B and R, all three)",
      starters: 0b111,
      rules: vectorRules(2),
      signers: ["P", "B", "R"],
      problem: "NOT_NEEDED",
      key: "transactions.do.recovery.notNeeded",
      member: /^Wallet 0xf699be/,
    },
    {
      name: "a waiting change, and starters who can't cancel it",
      starters: 1 << INDEX.R,
      rules: rulesOf(DEFAULT_READ, waiting("weakening")),
      signers: ["R"],
      problem: "STOP_NEEDED",
      key: "transactions.do.recovery.stopNeeded",
    },
    {
      name: "a recovery wallet alone",
      starters: B,
      rules,
      signers: ["B"],
      problem: null,
      key: null,
    },
  ];

  it.each(cases)("$name", (c) => {
    const input = {
      body: { ...DEFAULT, ...c.body, starters: c.starters },
      rules: c.rules,
      signers: who(c.signers),
      nowMs: T,
    };
    expect(recoveryStartProblem(input)).toBe(c.problem);
    const line = recoveryStartGuard("en-US", input);
    expect(line?.key ?? null).toBe(c.key);
    if (c.key !== null) {
      expect(line?.tone).toBe("bad");
      expect(messages[c.key]).toBeDefined();
    }
    expect(line?.values?.["member"]).toEqual(
      c.member === undefined ? undefined : expect.stringMatching(c.member)
    );
  });
});

describe("a recovery's wait, in lines for the screen", () => {
  const timing = (signers: string[], rules: WalletRulesRead | null) =>
    recoveryStartTiming({
      rules,
      signers: who(signers),
      nowMs: T,
      policyDelayMs: POLICY_DELAY_MS,
    });

  it("waits by who starts it, and says what it takes the place of", () => {
    const rules = rulesOf(DEFAULT_READ);
    expect(timing(["B"], rules)).toEqual({
      delay: "normal",
      appliesAtMs: T + 7 * DAY,
      replaces: null,
    });
    expect(timing(["R"], rules)).toEqual({
      delay: "helpers",
      appliesAtMs: T + 14 * DAY,
      replaces: null,
    });
    expect(timing(["B", "R"], rules)).toEqual({
      delay: "fast",
      appliesAtMs: T + POLICY_DELAY_MS,
      replaces: null,
    });
    expect(timing(["P"], rules)).toBeNull();
    expect(timing(["X"], rules)).toBeNull();
    expect(timing(["B"], null)).toBeNull();

    const keys = (signers: string[], read: WalletRulesRead) => {
      const t = timing(signers, read);
      return t === null ? null : recoveryStartFacts("en-US", t);
    };
    const each = [
      keys(["B"], rules),
      keys(["R"], rules),
      keys(["B", "R"], rules),
      keys(["B"], rulesOf(DEFAULT_READ, waiting("recovery"))),
      keys(["B"], rulesOf(DEFAULT_READ, waiting("weakening"))),
    ];
    expect(each.map((lines) => lines?.map((line) => line.key))).toEqual([
      ["transactions.do.recovery.normal"],
      ["transactions.do.recovery.helpers"],
      ["transactions.do.recovery.fast"],
      [
        "transactions.do.recovery.normal",
        "transactions.do.recovery.replaces.recovery",
      ],
      [
        "transactions.do.recovery.normal",
        "transactions.do.recovery.replaces.weakening",
      ],
    ]);
    for (const line of each.flatMap((lines) => lines ?? [])) {
      expect(messages[line.key]).toBeDefined();
    }
    expect(each[0]?.[0]?.values?.["time"]).toEqual(expect.any(String));
  });

  it("names who can start one, and fills in the starters from the signers", () => {
    expect(
      recoveryMembers(DEFAULT_READ).map((member) => member.address)
    ).toEqual([WHO.B, WHO.R]);
    const rules = rulesOf(DEFAULT_READ);
    expect(startersOf(rules, [WHO.B, WHO.R], T)).toBe(0b110);
    expect(startersOf(rules, [WHO.R], T)).toBe(0b100);
    expect(startersOf(rules, [WHO.X], T)).toBeNull();
    expect(startersOf(rules, [WHO.B, WHO.B], T)).toBeNull();
    expect(startersOf(null, [WHO.B], T)).toBeNull();
    for (const key of [
      "transactions.do.recovery.lede",
      "transactions.records.RECOVERY_START.refused.SIGNER_THRESHOLD",
      "transactions.records.RECOVERY_START.refused.MEMBER_UNPROVEN",
    ]) {
      expect(messages[key]).toBeDefined();
    }
  });
});
