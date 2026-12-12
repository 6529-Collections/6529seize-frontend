/**
 * @jest-environment node
 */
import { WHO } from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import VECTORS from "@/__tests__/lib/chain-transactions/fixtures/walletPolicyVectors.json";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import type { PolicySet2Body } from "@/lib/chain/codec/walletOps";
import { CANCEL_KIND, POLICY_SET_2 } from "@/lib/chain/codec/walletOps";
import { policyReadOf } from "@/lib/chain-transactions/wallet/policyCheck";
import {
  isSoloStop,
  policyCancelFacts,
  policyCancelGuard,
  policyCancelPrefill,
  policyCancelProblem,
  policyDelayMsOf,
  policySetFacts,
  policySetGuard,
  policySetProblem,
  policySetTiming,
  SOLO_STOP_LANE,
  walletRevokeGuard,
  walletRevokeProblem,
} from "@/lib/chain-transactions/wallet/policyChange";
import type {
  WalletPending,
  WalletRulesRead,
} from "@/lib/chain-transactions/wallet/walletRules";

/**
 * A change of a wallet's rules, a cancel of a waiting change, and a
 * permission taken back by a wallet with rules, as the page judges them
 * before any draft, against the validator's vectors for the default rules
 * (P an everyday wallet, B a recovery wallet, R a recovery contact) and
 * the two-signer rules of P and B, with P named to stop a recovery alone.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const DAY = 86_400_000;

const policyOf = (bytes: string): PolicySet2Body =>
  decodeCe(POLICY_SET_2.body, hexBytes(bytes));

const DEFAULT = policyOf(VECTORS.policy.default);
const TWO = policyOf(VECTORS.policy.twoSigners);

/** The chain's result codes, by the names the page gives them. */
const CODES: Readonly<Record<string, string>> = {
  SIGNER_THRESHOLD: "0x0212",
  SOLO_WAIT: "0x0212",
  KEY_NOT_BOUND: "0x0205",
  SIGNATURE_LIST: "0x010F",
  NOT_FOUND: "0x1002",
};

const outcome = (problem: string | null): string =>
  problem === null ? "admitted" : (CODES[problem] ?? problem);

const who = (names: readonly string[]): string[] =>
  names.map((name) => WHO[name as keyof typeof WHO]);

/** A signers vector's nonce lane: the case's own field, else 0. */
function nonceLaneOf(vector: object): number {
  const field = (vector as Readonly<Record<string, unknown>>)["lane"];
  return typeof field === "number" ? field : 0;
}

/**
 * The nonce lane of each solo-stop vector, in order. Their ids name it;
 * only the fourth is on a safety nonce lane (8).
 */
const SOLO_STOP_NONCE_LANES = [0, 0, 0, 8, 0, 0, 0, 0];

/** The wallet's rules as GET /v1/wallets/{wallet} serves them. */
function rulesOf(
  policy: PolicySet2Body,
  more: {
    readonly pending?:
      | { kind: WalletPending["kind"]; appliesAtMs: number }
      | undefined;
    readonly lastSoloStopMs?: number;
  } = {}
): WalletRulesRead {
  const read = policyReadOf(policy);
  return {
    wallet: WHO.P,
    timeMs: 0,
    balance: 0n,
    policy: read,
    lock: null,
    cooldown: [],
    pending:
      more.pending === undefined ? null : { ...more.pending, policy: read },
    lastSoloStopMs: more.lastSoloStopMs ?? 0,
    soloStopAgainAtMs: null,
  };
}

describe("a change of the wallet's rules", () => {
  const T = 1_800_000_000_000;

  it.each(VECTORS.signers.filter((c) => c.operation === "policy"))(
    "$id: $expect",
    (vector) => {
      const problem = policySetProblem({
        body: DEFAULT,
        rules: rulesOf(DEFAULT),
        signers: who(vector.signers),
        nowMs: T,
      });
      expect(outcome(problem)).toBe(vector.expect);
    }
  );

  const lower = { ...DEFAULT, dailyLimit: DEFAULT.dailyLimit / 2n };
  const higher = { ...DEFAULT, dailyLimit: DEFAULT.dailyLimit * 2n };
  const recovery = {
    pending: { kind: "recovery" as const, appliesAtMs: T + 7 * DAY },
  };

  it("refuses a looser change while a recovery waits, but not a stricter one", () => {
    const rules = rulesOf(DEFAULT, recovery);
    const by = (body: PolicySet2Body, signers: string[]) =>
      policySetProblem({ body, rules, signers, nowMs: T });
    expect(by(higher, [WHO.P, WHO.B])).toBe("RECOVERY_PENDING");
    expect(by(lower, [WHO.P, WHO.B])).toBeNull();
    // A recovery contact's signature makes even a stricter change wait.
    expect(by(lower, [WHO.P, WHO.R])).toBe("RECOVERY_PENDING");
    // Once the recovery has applied, nothing waits.
    expect(
      policySetProblem({
        body: higher,
        rules,
        signers: [WHO.P, WHO.B],
        nowMs: T + 7 * DAY,
      })
    ).toBeNull();
  });

  it("has a wallet set its first rules alone, and checks the rules first", () => {
    const first = { rules: null, nowMs: T };
    expect(
      policySetProblem({ ...first, body: DEFAULT, signers: [WHO.P] })
    ).toBe(null);
    expect(
      policySetProblem({ ...first, body: DEFAULT, signers: [WHO.P, WHO.B] })
    ).toBe("FIRST_ALONE");
    expect(
      policySetProblem({
        ...first,
        body: { ...DEFAULT, recoveryDelayDays: 1 },
        signers: [WHO.P],
      })
    ).toBe("recoveryDelay");
  });

  it("says each refusal in words the page has", () => {
    const rules = rulesOf(DEFAULT, recovery);
    const cases: [PolicySet2Body, WalletRulesRead | null, string[], string][] =
      [
        [
          { ...DEFAULT, recoveryDelayDays: 1 },
          rules,
          [WHO.P, WHO.B],
          "transactions.do.rules.refused.recoveryDays",
        ],
        [DEFAULT, null, [WHO.P, WHO.B], "transactions.do.rules.firstAlone"],
        [DEFAULT, rules, [WHO.P, WHO.P], "transactions.do.member.signedTwice"],
        [
          DEFAULT,
          rules,
          [WHO.X],
          "transactions.records.POLICY_SET.refused.KEY_NOT_BOUND",
        ],
        [
          DEFAULT,
          rules,
          [WHO.B, WHO.R],
          "transactions.records.POLICY_SET.refused.SIGNER_THRESHOLD",
        ],
        [
          higher,
          rules,
          [WHO.P, WHO.B],
          "transactions.records.POLICY_SET.refused.RECOVERY_PENDING",
        ],
      ];
    for (const [body, read, signers, key] of cases) {
      const line = policySetGuard({ body, rules: read, signers, nowMs: T });
      expect(line).toEqual({ tone: "bad", key });
      expect(messages[key]).toBeDefined();
    }
    expect(
      policySetGuard({ body: lower, rules, signers: [WHO.P, WHO.B], nowMs: T })
    ).toBeNull();
  });

  it("says when the change applies", () => {
    const delay = 2 * DAY;
    const weakening = {
      pending: { kind: "weakening" as const, appliesAtMs: T + DAY },
    };
    const timing = (
      body: PolicySet2Body,
      rules: WalletRulesRead | null,
      signers: string[]
    ) =>
      policySetTiming({ body, rules, signers, nowMs: T, policyDelayMs: delay });
    expect(timing(DEFAULT, null, [WHO.P])).toEqual({
      atOnce: true,
      first: true,
      dropsWaiting: false,
    });
    expect(timing(lower, rulesOf(DEFAULT, weakening), [WHO.P, WHO.B])).toEqual({
      atOnce: true,
      first: false,
      dropsWaiting: true,
    });
    expect(timing(higher, rulesOf(DEFAULT, weakening), [WHO.P, WHO.B])).toEqual(
      {
        atOnce: false,
        appliesAtMs: T + delay,
        byHelper: false,
        replacesWaiting: true,
      }
    );
    const helper = timing(lower, rulesOf(DEFAULT), [WHO.P, WHO.R]);
    expect(helper).toEqual({
      atOnce: false,
      appliesAtMs: T + delay,
      byHelper: true,
      replacesWaiting: false,
    });
    const lines = policySetFacts("en-US", helper);
    expect(lines.map((line) => line.key)).toEqual([
      "transactions.do.rules.waits.helper",
    ]);
    expect(lines[0]?.values?.["time"]).toEqual(expect.any(String));
    for (const t of [
      timing(DEFAULT, null, [WHO.P]),
      timing(lower, rulesOf(DEFAULT, weakening), [WHO.P, WHO.B]),
      timing(higher, rulesOf(DEFAULT, weakening), [WHO.P, WHO.B]),
    ]) {
      for (const line of policySetFacts("en-US", t)) {
        expect(messages[line.key]).toBeDefined();
      }
    }
  });

  it("reads how long a looser change waits from the chain's figures", () => {
    expect(policyDelayMsOf({ policyDelayMs: "172800000" })).toBe(172_800_000);
    expect(policyDelayMsOf({ policyDelayMs: 172_800_000 })).toBeNull();
    expect(policyDelayMsOf({})).toBeNull();
    expect(policyDelayMsOf(null)).toBeNull();
  });
});

describe("a cancel of a waiting change", () => {
  it.each(VECTORS.signers.filter((c) => c.operation === "cancel"))(
    "$id: $expect",
    (vector) => {
      const T = 1_800_000_000_000;
      const problem = policyCancelProblem({
        body: { kind: CANCEL_KIND.RECOVERY },
        rules: rulesOf(DEFAULT, {
          pending: { kind: "recovery", appliesAtMs: T + DAY },
        }),
        signers: who(vector.signers),
        nonceLane: nonceLaneOf(vector),
        nowMs: T,
      });
      expect(outcome(problem)).toBe(vector.expect);
    }
  );

  it.each(VECTORS.cancelWaits)("$id", (vector) => {
    const pending =
      vector.pending === null
        ? undefined
        : {
            kind:
              vector.pending.kind === "RECOVERY"
                ? ("recovery" as const)
                : ("weakening" as const),
            appliesAtMs: vector.pending.appliesAtMs,
          };
    const problem = policyCancelProblem({
      body: { kind: vector.kind },
      rules: rulesOf(DEFAULT, { pending }),
      signers: who(vector.signers),
      nonceLane: 0,
      nowMs: vector.t,
    });
    expect(vector.principal).toBe("zero");
    expect(outcome(problem)).toBe(vector.ruleVersion12.expect);
  });

  it("lets the member named for it stop a recovery alone once in 30 days", () => {
    expect(VECTORS.soloStop).toHaveLength(SOLO_STOP_NONCE_LANES.length);
    let last = 0;
    for (const [i, vector] of VECTORS.soloStop.entries()) {
      const policy = vector.id.includes("three-signer default") ? DEFAULT : TWO;
      const recovery = vector.pending === "RECOVERY";
      const rules = rulesOf(policy, {
        pending: {
          kind: recovery ? "recovery" : "weakening",
          appliesAtMs: vector.t + DAY,
        },
        lastSoloStopMs: last,
      });
      const signers = who(vector.signers);
      const problem = policyCancelProblem({
        body: {
          kind: recovery ? CANCEL_KIND.RECOVERY : CANCEL_KIND.WEAKENING,
        },
        rules,
        signers,
        nonceLane: SOLO_STOP_NONCE_LANES[i] ?? 0,
        nowMs: vector.t,
      });
      expect([vector.id, outcome(problem)]).toEqual([vector.id, vector.expect]);
      if (problem === null && isSoloStop(rules, signers, vector.t)) {
        last = vector.t;
      }
      expect([vector.id, last]).toEqual([vector.id, vector.lastSoloStopMs]);
    }
  });

  it("is ready to sign for whatever waits", () => {
    const T = 1_800_000_000_000;
    expect(policyCancelPrefill(null, T)).toBeNull();
    expect(policyCancelPrefill(rulesOf(DEFAULT), T)).toBeNull();
    const zero = `0x${"00".repeat(32)}`;
    expect(
      policyCancelPrefill(
        rulesOf(DEFAULT, { pending: { kind: "recovery", appliesAtMs: T + 1 } }),
        T
      )
    ).toEqual({ kind: CANCEL_KIND.RECOVERY, proposalId: zero });
    expect(
      policyCancelPrefill(
        rulesOf(DEFAULT, {
          pending: { kind: "weakening", appliesAtMs: T + 1 },
        }),
        T
      )
    ).toEqual({ kind: CANCEL_KIND.WEAKENING, proposalId: zero });
    // A change due by then has applied: nothing is left to cancel.
    expect(
      policyCancelPrefill(
        rulesOf(DEFAULT, { pending: { kind: "recovery", appliesAtMs: T } }),
        T
      )
    ).toBeNull();
    expect(SOLO_STOP_LANE).toBeLessThan(8);
  });

  it("says each refusal, and what waits, in words the page has", () => {
    const T = 1_800_000_000_000;
    const rules = rulesOf(TWO, {
      pending: { kind: "recovery", appliesAtMs: T + DAY },
      lastSoloStopMs: T - DAY,
    });
    const guard = (kind: number, signers: string[]) =>
      policyCancelGuard("en-US", {
        body: { kind },
        rules,
        signers,
        nonceLane: 0,
        nowMs: T,
      });
    const wait = guard(CANCEL_KIND.RECOVERY, [WHO.P]);
    expect(wait?.key).toBe("transactions.do.cancel.soloWait");
    expect(wait?.values?.["member"]).toMatch(/^Wallet 0xf699be/);
    expect(guard(CANCEL_KIND.CONTROL, [WHO.P])?.key).toBe(
      "transactions.do.cancel.kind"
    );
    expect(guard(CANCEL_KIND.WEAKENING, [WHO.P, WHO.B])?.key).toBe(
      "transactions.records.POLICY_CANCEL.refused.NOT_FOUND"
    );
    expect(guard(CANCEL_KIND.RECOVERY, [WHO.P, WHO.P])?.key).toBe(
      "transactions.do.member.signedTwice"
    );
    expect(guard(CANCEL_KIND.RECOVERY, [WHO.X])?.key).toBe(
      "transactions.records.POLICY_CANCEL.refused.KEY_NOT_BOUND"
    );
    expect(guard(CANCEL_KIND.RECOVERY, [WHO.P, WHO.B])).toBeNull();
    const facts = policyCancelFacts("en-US", rules, T);
    expect(facts.map((line) => line.key)).toEqual([
      "transactions.do.cancel.recovery",
      "transactions.do.cancel.soloAgain",
    ]);
    const free = rulesOf(TWO, {
      pending: { kind: "recovery", appliesAtMs: T + DAY },
    });
    expect(policyCancelFacts("en-US", free, T).map((l) => l.key)).toEqual([
      "transactions.do.cancel.recovery",
      "transactions.do.cancel.solo",
    ]);
    expect(policyCancelFacts("en-US", null, T).map((l) => l.key)).toEqual([
      "transactions.do.cancel.none",
    ]);
    for (const key of [
      "transactions.do.cancel.soloWait",
      "transactions.do.cancel.kind",
      "transactions.do.cancel.recovery",
      "transactions.do.cancel.weakening",
      "transactions.do.cancel.solo",
      "transactions.do.cancel.soloAgain",
      "transactions.do.cancel.none",
      "transactions.records.POLICY_CANCEL.refused.NOT_FOUND",
      "transactions.records.POLICY_CANCEL.refused.KEY_NOT_BOUND",
      "transactions.records.POLICY_CANCEL.refused.SIGNER_THRESHOLD",
    ]) {
      expect(messages[key]).toBeDefined();
    }
  });
});

describe("a permission taken back by a wallet with rules", () => {
  it.each(VECTORS.signers.filter((c) => c.operation === "revoke"))(
    "$id: $expect",
    (vector) => {
      const problem = walletRevokeProblem({
        rules: rulesOf(DEFAULT),
        signers: who(vector.signers),
        nonceLane: 0,
        nowMs: 0,
      });
      expect(outcome(problem)).toBe(vector.expect);
    }
  );

  it("takes one member alone or the payment signers, and on the safety nonce lanes only those who keep the rules", () => {
    const rules = rulesOf(DEFAULT);
    const problem = (signers: string[], nonceLane: number) =>
      walletRevokeProblem({ rules, signers, nonceLane, nowMs: 0 });
    expect(problem([WHO.P, WHO.B], 0)).toBeNull();
    expect(problem([WHO.P], 8)).toBe("SIGNER_THRESHOLD");
    expect(problem([WHO.B], 8)).toBeNull();
    expect(problem([WHO.B, WHO.R], 0)).toBe("KEY_NOT_BOUND");
    expect(
      walletRevokeProblem({
        rules: null,
        signers: [WHO.P],
        nonceLane: 0,
        nowMs: 0,
      })
    ).toBeNull();
    const line = walletRevokeGuard({
      rules,
      signers: [WHO.P],
      nonceLane: 8,
      nowMs: 0,
    });
    expect(line?.key).toBe(
      "transactions.records.CAPABILITY_REVOKE.refused.SIGNER_THRESHOLD"
    );
    expect(messages[line?.key ?? ""]).toBeDefined();
    expect(
      walletRevokeGuard({ rules, signers: [WHO.R], nonceLane: 0, nowMs: 0 })
        ?.key
    ).toBe("transactions.records.CAPABILITY_REVOKE.refused.KEY_NOT_BOUND");
  });
});
