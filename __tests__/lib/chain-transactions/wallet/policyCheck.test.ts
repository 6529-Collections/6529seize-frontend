/**
 * @jest-environment node
 */
import VECTORS from "@/__tests__/lib/chain-transactions/fixtures/walletPolicyVectors.json";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import type { PolicySet2Body } from "@/lib/chain/codec/walletOps";
import { POLICY_SET_2 } from "@/lib/chain/codec/walletOps";
import {
  policyBodyOf,
  policyReadOf,
  strengthens,
  walletPolicyFault,
  walletPolicyFaultKey,
  type WalletPolicyFault,
} from "@/lib/chain-transactions/wallet/policyCheck";
import { RULE_CLASS } from "@/lib/chain-transactions/wallet/policyRules";

/**
 * A wallet's rules checked as the 6529 chain checks them before anything
 * else, and compared with the rules in force as it decides whether a
 * change applies at once, against the validator's vectors: the default
 * rules of P (an everyday wallet), B (a recovery wallet) and R (a
 * recovery contact), and the two-signer rules of P and B.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

const policyOf = (bytes: string): PolicySet2Body =>
  decodeCe(POLICY_SET_2.body, hexBytes(bytes));

const DEFAULT = policyOf(VECTORS.policy.default);
const TWO = policyOf(VECTORS.policy.twoSigners);

/** What each refused vector's reason is, by the check that names it. */
const FAULTS: Readonly<Record<string, WalletPolicyFault>> = {
  "a helper in the MONEY rule": "helperInMoney",
  "a helper in the EVERYDAY rule": "helperInMoney",
  "a POLICY rule only a helper can meet: ALL [P, R]": "policyNeedsHelper",
  "recoveryDelayDays 1": "recoveryDelay",
  "recoveryDelayDays 31": "recoveryDelay",
  "dailyLimit 2^96": "dailyLimit",
  "version 1 in a version 2 body": "version",
  "a member of kind 2 ACCOUNT (reserved)": "memberKind",
  "a member of kind 4 HELPER_ACCOUNT (reserved)": "memberKind",
  "an AFTER node: version 2 is direct mode only": "nodeOp",
  "soloStop naming a helper": "soloStop",
  "soloStop 3: no such member": "soloStop",
};

/** An identity's Policy version 1, which is no wallet's body. */
const IDENTITY_V1 = "EVERYDAY in an identity's policy (version 1)";

describe("the chain's limits on a wallet's rules", () => {
  it("takes the vectors' default and two-signer rules", () => {
    expect(walletPolicyFault(DEFAULT)).toBeNull();
    expect(walletPolicyFault(TWO)).toBeNull();
  });

  it.each(VECTORS.limits.filter((c) => c.id !== IDENTITY_V1))(
    "$id: $expect",
    (vector) => {
      const fault = walletPolicyFault(policyOf(vector.bytes));
      if (vector.expect === "passes") {
        expect(fault).toBeNull();
      } else {
        expect(vector.expect).toBe("0x010D");
        expect(fault).toBe(FAULTS[vector.id]);
      }
    }
  );

  it("doesn't read an identity's rules as a wallet's", () => {
    const vector = VECTORS.limits.find((c) => c.id === IDENTITY_V1);
    expect(vector?.expect).toBe("0x010D");
    expect(() => policyOf(vector?.bytes ?? "0x")).toThrow();
  });

  type Node = PolicySet2Body["nodes"][number];
  const node = (
    ruleClass: number,
    op: number,
    inputs: number[],
    arg: string
  ): Node => ({ class: ruleClass, op, inputs, arg: arg as Node["arg"] });
  const m = (c: number, k: number) => node(c, 1, [], `0x0${k.toString(16)}`);
  const any = (c: number, inputs: number[]) => node(c, 3, inputs, "0x");
  const atLeast = (c: number, k: number, inputs: number[]) =>
    node(c, 4, inputs, `0x0${k}`);
  /** The default rules with one class's rule replaced. */
  const withRule = (ruleClass: number, run: Node[]): PolicySet2Body => {
    const nodes = DEFAULT.nodes.filter((n) => n.class !== ruleClass);
    const at = nodes.findIndex((n) => n.class > ruleClass);
    const place = at === -1 ? nodes.length : at;
    return {
      ...DEFAULT,
      nodes: [...nodes.slice(0, place), ...run, ...nodes.slice(place)],
    };
  };
  const STOP = RULE_CLASS.STOP;

  it.each<[WalletPolicyFault, PolicySet2Body]>([
    ["memberCount", { ...DEFAULT, members: [] }],
    [
      "memberZero",
      {
        ...DEFAULT,
        members: [
          ...DEFAULT.members.slice(0, 2),
          { kind: 3, id: `0x${"00".repeat(32)}` },
        ],
      },
    ],
    [
      "memberKind",
      {
        ...DEFAULT,
        members: [
          ...DEFAULT.members.slice(0, 2),
          { kind: 3, id: `0x01${"00".repeat(31)}` },
        ],
      },
    ],
    [
      "membersRepeat",
      {
        ...DEFAULT,
        members: [
          ...DEFAULT.members.slice(0, 2),
          ...DEFAULT.members.slice(0, 1),
        ],
      },
    ],
    ["runs", { ...DEFAULT, nodes: [...DEFAULT.nodes].reverse() }],
    [
      "classes",
      { ...DEFAULT, nodes: DEFAULT.nodes.filter((n) => n.class !== 2) },
    ],
    ["classes", withRule(6, [m(6, 0)])],
    ["forwardInput", withRule(STOP, [m(STOP, 1), any(STOP, [0, 1])])],
    ["repeatedInput", withRule(STOP, [m(STOP, 1), any(STOP, [0, 0])])],
    ["inputs", withRule(STOP, [m(STOP, 1), node(STOP, 3, [], "0x")])],
    ["memberIndex", withRule(STOP, [m(STOP, 3)])],
    ["atLeastK", withRule(STOP, [m(STOP, 1), atLeast(STOP, 2, [0])])],
    ["atLeastK", withRule(STOP, [m(STOP, 1), atLeast(STOP, 0, [0])])],
    [
      "memberTwice",
      withRule(STOP, [m(STOP, 1), m(STOP, 1), any(STOP, [0, 1])]),
    ],
    ["unreachable", withRule(STOP, [m(STOP, 1), m(STOP, 0)])],
    [
      "depth",
      withRule(STOP, [
        m(STOP, 1),
        any(STOP, [0]),
        any(STOP, [1]),
        any(STOP, [2]),
        any(STOP, [3]),
      ]),
    ],
    [
      "runLength",
      withRule(
        STOP,
        Array.from({ length: 33 }, () => m(STOP, 1))
      ),
    ],
  ])("refuses %s", (fault, body) => {
    expect(walletPolicyFault(body)).toBe(fault);
  });

  it("takes a rule 4 deep, and 16 members, and refuses rules past 1,750 bytes", () => {
    const deep = withRule(STOP, [
      m(STOP, 1),
      any(STOP, [0]),
      any(STOP, [1]),
      any(STOP, [2]),
    ]);
    expect(walletPolicyFault(deep)).toBeNull();
    const sixteen = Array.from({ length: 16 }, (_, k) => k);
    const members = sixteen.map((i) => ({
      kind: 1,
      id: `0x${"00".repeat(12)}${(i + 1).toString(16).padStart(40, "0")}`,
    })) as PolicySet2Body["members"];
    const wide = withRule(STOP, [
      ...sixteen.map((k) => m(STOP, k)),
      atLeast(STOP, 1, sixteen),
    ]);
    expect(walletPolicyFault({ ...wide, members })).toBeNull();
    // Each rule: any one of 16 members, 15 times over, then any of those.
    const bigRun = (c: number): Node[] => [
      ...sixteen.map((k) => m(c, k)),
      ...Array.from({ length: 15 }, () => any(c, sixteen)),
      any(
        c,
        Array.from({ length: 15 }, (_, j) => 16 + j)
      ),
    ];
    const big: PolicySet2Body = {
      ...DEFAULT,
      members,
      nodes: [
        ...bigRun(RULE_CLASS.MONEY),
        ...bigRun(RULE_CLASS.POLICY),
        ...bigRun(RULE_CLASS.RECOVERY),
      ],
    };
    expect(walletPolicyFault(big)).toBe("size");
  });

  it("says each fault in words the page has", () => {
    const missing = Object.values(FAULTS)
      .concat(["memberCount", "runs", "depth", "memberTwice", "size"])
      .map(walletPolicyFaultKey)
      .filter((key) => messages[key] === undefined);
    expect(missing).toEqual([]);
  });
});

describe("whether a change applies at once", () => {
  it.each(VECTORS.strengthening)("$id: $result", (vector) => {
    const old = vector.id.includes("two-signer") ? TWO : DEFAULT;
    const atOnce =
      strengthens(policyReadOf(old), policyReadOf(policyOf(vector.bytes))) &&
      !vector.helperSigned;
    expect(atOnce ? "at once" : "waits policyDelayMs").toBe(vector.result);
  });

  it("keeps the same rules at once, and a new member or a dropped rule waits", () => {
    const read = policyReadOf(DEFAULT);
    expect(strengthens(read, read)).toBe(true);
    expect(strengthens(policyReadOf(TWO), read)).toBe(false);
    const noEveryday = policyReadOf({
      ...DEFAULT,
      nodes: DEFAULT.nodes.filter((n) => n.class !== RULE_CLASS.EVERYDAY),
    });
    expect(strengthens(read, noEveryday)).toBe(false);
    expect(strengthens(noEveryday, read)).toBe(false);
  });
});

describe("the rules in force as a body", () => {
  it("gives back the body the rules were read from", () => {
    expect(policyBodyOf(policyReadOf(DEFAULT))).toEqual(DEFAULT);
    expect(policyBodyOf(policyReadOf(TWO))).toEqual(TWO);
  });

  it("can't rebuild a member whose id the read doesn't give", () => {
    const read = policyReadOf(DEFAULT);
    const lost = {
      ...read,
      members: read.members.map((member, i) =>
        i === 2 ? { ...member, address: null } : member
      ),
    };
    expect(policyBodyOf(lost)).toBeNull();
  });
});
