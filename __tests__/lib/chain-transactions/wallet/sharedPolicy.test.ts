/**
 * @jest-environment node
 */
import { WHO } from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { encodeCe } from "@/lib/chain/codec/ce";
import { SHARED_CREATE_BODY } from "@/lib/chain/codec/sharedOps";
import { RULE_CLASS } from "@/lib/chain-transactions/wallet/policyRules";
import { walletFactsOf } from "@/lib/chain-transactions/wallet/shared";
import type { WalletFacts } from "@/lib/chain-transactions/wallet/shared";
import {
  memberProof,
  SHARED_NODE as N,
  SHARED_POLICY_RULES,
  sharedCreateProblem,
  sharedCreateRefusal,
  sharedPolicyFault,
  sharedPolicyFaultKey,
  sharedPolicyGuard,
} from "@/lib/chain-transactions/wallet/sharedPolicy";
import type {
  SharedCreateInput,
  SharedPolicyFault,
} from "@/lib/chain-transactions/wallet/sharedPolicy";

/**
 * A shared wallet's rules, checked as chain-tx `shared.rs` checks them:
 * its own tests' cases (`limits`, `the_flat_form`,
 * `inputs_and_members_once`, `rep_reads_follow_the_rule_set`,
 * `node_arguments`, `weight_argument_limits`, `rule_limits`,
 * `the_size_and_member_limits`) and `delay_cap.rs`'s cap, then a new
 * shared wallet's members as SHARED_CREATE's handler checks them.
 */

type Hex = `0x${string}`;
interface Node {
  class: number;
  op: number;
  inputs: number[];
  arg: Hex;
}
interface Body {
  version: number;
  members: { kind: number; id: Hex }[];
  nodes: Node[];
}

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const hex = (bytes: readonly number[]): Hex =>
  `0x${bytes.map((b) => b.toString(16).padStart(2, "0")).join("")}`;
/** `x` as `n` big-endian bytes. */
const be = (x: bigint | number, n: number): number[] =>
  Array.from({ length: n }, (_, i) =>
    Number((BigInt(x) >> BigInt(8 * (n - 1 - i))) & 0xffn)
  );

const node = (op: number, inputs: number[], arg: number[]): Node => ({
  class: 0,
  op,
  inputs,
  arg: hex(arg),
});
const m = (i: number) => node(N.MEMBER, [], [i]);
const k = (count: number, inputs: number[]) =>
  node(N.AT_LEAST, inputs, [count]);
const all = (inputs: number[]) => node(N.ALL, inputs, []);
const any = (inputs: number[]) => node(N.ANY, inputs, []);
const range = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => from + i);
const after = (t: bigint) => node(N.AFTER, [], be(t, 8));
const delay = (hours: number) => node(N.DELAY, [], be(hours, 4));
const tdhSum = (min: number, capBps: number, floor: number) =>
  node(N.TDH_SUM, [], [...be(min, 8), ...be(capBps, 2), ...be(floor, 8)]);
const tdhShare = (bps: number, capBps: number, floor: number) =>
  node(N.TDH_SHARE, [], [...be(bps, 2), ...be(capBps, 2), ...be(floor, 8)]);
const tdhCount = (perSigner: number, count: number) =>
  node(N.TDH_COUNT, [], [...be(perSigner, 8), ...be(count, 4)]);
const CATEGORY: number[] = new Array(32).fill(0x5a);
const repSum = (min: number, capBps: number, floor: number) =>
  node(
    N.REP_SUM,
    [],
    [...CATEGORY, ...be(min, 8), ...be(capBps, 2), ...be(floor, 8)]
  );
const repCount = (perSigner: number, count: number, minRaters: number) =>
  node(
    N.REP_COUNT,
    [],
    [...CATEGORY, ...be(perSigner, 8), ...be(count, 4), ...be(minRaters, 4)]
  );

/** The address word of the address of twenty bytes `i`. */
const wordOf = (i: number): Hex =>
  `0x${"00".repeat(12)}${i.toString(16).padStart(2, "0").repeat(20)}`;

/** Replaces a class's run, placed before the first node of a higher class. */
function setRule(body: Body, ruleClass: number, nodes: Node[]): Body {
  const kept = body.nodes.filter((n) => n.class !== ruleClass);
  const at = kept.findIndex((n) => n.class > ruleClass);
  const tagged = nodes.map((n) => ({ ...n, class: ruleClass }));
  const place = at === -1 ? kept.length : at;
  return {
    ...body,
    nodes: [...kept.slice(0, place), ...tagged, ...kept.slice(place)],
  };
}

/** Members [1; 20] to [n; 20], MONEY's and POLICY's rules. */
function policy(n: number, money: Node[], rulesRule: Node[]): Body {
  const members = range(1, n + 1).map((i) => ({ kind: 1, id: wordOf(i) }));
  const body = { version: 1, members, nodes: [] };
  return setRule(
    setRule(body, RULE_CLASS.MONEY, money),
    RULE_CLASS.POLICY,
    rulesRule
  );
}

const twoOfThree = () => [m(0), m(1), m(2), k(2, [0, 1, 2])];
const OK = policy(3, twoOfThree(), [m(0), m(1), m(2), k(3, [0, 1, 2])]);

/** OK with one change. */
function withChange(change: (body: Body) => void): SharedPolicyFault | null {
  const body: Body = structuredClone(OK);
  change(body);
  return sharedPolicyFault(body);
}

const node0 = (body: Body, i: number): Node => body.nodes[i] as Node;

describe("a shared wallet's rules, as the chain checks them", () => {
  it("takes a two-of-three rule, and keeps maxSharedMembers a rule value", () => {
    expect(sharedPolicyFault(OK)).toBeNull();
    expect(
      sharedPolicyFault(OK, { ...SHARED_POLICY_RULES, maxSharedMembers: 2 })
    ).toBe("memberCount");
  });

  it.each<[string, (b: Body) => void, SharedPolicyFault]>([
    ["version 2", (b: Body) => (b.version = 2), "version"],
    ["no member", (b: Body) => (b.members = []), "memberCount"],
    [
      "17 members",
      (b: Body) =>
        (b.members = range(1, 18).map((i) => ({ kind: 1, id: wordOf(i) }))),
      "memberCount",
    ],
    [
      "kind 2, reserved",
      (b: Body) => ((b.members[1] as Body["members"][0]).kind = 2),
      "memberKind",
    ],
    [
      "a helper",
      (b: Body) => ((b.members[1] as Body["members"][0]).kind = 3),
      "memberKind",
    ],
    [
      "an id that's no address word",
      (b: Body) =>
        ((b.members[1] as Body["members"][0]).id = `0x${"09".repeat(32)}`),
      "memberKind",
    ],
    [
      "the zero address",
      (b: Body) =>
        ((b.members[1] as Body["members"][0]).id = `0x${"00".repeat(32)}`),
      "memberZero",
    ],
    [
      "a member twice",
      (b: Body) => ((b.members[2] as Body["members"][0]).id = wordOf(1)),
      "membersRepeat",
    ],
    [
      "a member twice, in either case",
      (b: Body) => {
        (b.members[1] as Body["members"][0]).id = wordOf(0xab);
        (b.members[2] as Body["members"][0]).id =
          `0x${"00".repeat(12)}${"AB".repeat(20)}`;
      },
      "membersRepeat",
    ],
    [
      "one MONEY run",
      (b: Body) => b.nodes.slice(4).forEach((n) => (n.class = 1)),
      "classes",
    ],
    [
      "a class past RECOVERY",
      (b: Body) => b.nodes.slice(4).forEach((n) => (n.class = 4)),
      "classes",
    ],
    ["LEVEL_COUNT, reserved", (b: Body) => (node0(b, 3).op = 21), "nodeOp"],
    ["a 2-byte member", (b: Body) => (node0(b, 0).arg = "0x0000"), "nodeOp"],
    ["a member with inputs", (b: Body) => (node0(b, 1).inputs = [0]), "inputs"],
    ["a group with none", (b: Body) => (node0(b, 3).inputs = []), "inputs"],
    [
      "a later input",
      (b: Body) => (node0(b, 3).inputs = [0, 4]),
      "forwardInput",
    ],
    ["AT_LEAST 4 of 3", (b: Body) => (node0(b, 3).arg = "0x04"), "atLeastK"],
    ["member 3 of 3", (b: Body) => (node0(b, 2).arg = "0x03"), "memberIndex"],
    [
      "an input past the run's own nodes",
      (b: Body) => (node0(b, 7).inputs = [0, 1, 3]),
      "forwardInput",
    ],
  ])("refuses %s", (_name, change, fault) => {
    expect(withChange(change)).toBe(fault);
  });

  it("takes time nodes in the rule for payments only, and 8 weight nodes", () => {
    const timed = [m(0), after(0n), all([0, 1])];
    expect(sharedPolicyFault(setRule(OK, RULE_CLASS.MONEY, timed))).toBeNull();
    expect(sharedPolicyFault(setRule(OK, RULE_CLASS.POLICY, timed))).toBe(
      "proposalClass"
    );
    expect(sharedPolicyFault(setRule(OK, RULE_CLASS.RECOVERY, timed))).toBe(
      "proposalClass"
    );
    const weighed = (count: number) =>
      setRule(OK, RULE_CLASS.MONEY, [
        ...new Array(count).fill(tdhCount(1, 1)),
        any(range(0, count)),
      ]);
    expect(sharedPolicyFault(weighed(9))).toBe("weightNodes");
    expect(sharedPolicyFault(weighed(8))).toBeNull();
  });
});

describe("the flat form", () => {
  it("takes the classes in order, and refuses them out of it", () => {
    const withRecovery = setRule(
      setRule(OK, RULE_CLASS.RECOVERY, [m(0)]),
      RULE_CLASS.MONEY,
      [m(1)]
    );
    expect(withRecovery.nodes.map((n) => n.class)).toEqual([1, 2, 2, 2, 2, 3]);
    expect(sharedPolicyFault(withRecovery)).toBeNull();
    const swapped = {
      ...OK,
      nodes: [...OK.nodes.slice(4), ...OK.nodes.slice(0, 4)],
    };
    expect(sharedPolicyFault(swapped)).toBe("runs");
    const split = structuredClone(OK);
    [split.nodes[3], split.nodes[4]] = [
      OK.nodes[4] as Node,
      OK.nodes[3] as Node,
    ];
    expect(sharedPolicyFault(split)).toBe("runs");
    const long = setRule(OK, RULE_CLASS.MONEY, [
      ...new Array(32).fill(m(0)),
      any(range(0, 32)),
    ]);
    expect(sharedPolicyFault(long)).toBe("runLength");
    expect(sharedPolicyFault({ ...OK, nodes: [] })).toBe("classes");
  });
});

describe("inputs and members once", () => {
  const check = (money: Node[]) =>
    sharedPolicyFault(policy(2, money, [m(0), m(1), k(2, [0, 1])]));

  it.each([
    [[m(0), m(1), k(2, [0, 1])], null],
    [[m(0), m(1), k(2, [0, 0])], "repeatedInput"],
    [[m(0), m(1), any([1, 0, 1])], "repeatedInput"],
    [[m(0), m(0), k(2, [0, 1])], "memberTwice"],
    [[m(1), m(0), m(1), any([0, 1, 2])], "memberTwice"],
    [[m(0), m(0), k(3, [0, 1])], "atLeastK"],
    [[m(0), m(0), all([0, 1]), all([2]), all([3]), all([4])], "memberTwice"],
    [[m(0), all([0]), all([1]), all([2])], null],
    [[m(0), all([0]), all([1]), all([2]), all([3])], "depth"],
    [[m(0), m(1), m(1)], "memberTwice"],
    [[m(0), m(1)], "unreachable"],
    [[m(0), m(1), any([1])], "unreachable"],
    [[m(0), m(1), any([0]), any([1, 2])], null],
    [[m(0), m(1), any([0, 1]), any([0, 1])], "unreachable"],
  ] as const)("case %#: %s", (money, fault) => {
    expect(check([...money])).toBe(fault);
  });

  it("lets each rule name every member", () => {
    const body = policy(
      2,
      [m(0), m(1), any([0, 1])],
      [m(1), m(0), all([0, 1])]
    );
    expect(sharedPolicyFault(body)).toBeNull();
  });
});

describe("weight nodes and time nodes", () => {
  const money = (nodes: Node[], maxRepReads = 256) =>
    sharedPolicyFault(policy(2, nodes, [m(0)]), {
      ...SHARED_POLICY_RULES,
      maxRepReads,
    });
  const weight = (w: Node) => money([m(0), w, all([0, 1])]);

  it("bounds Rep reads by the rule set's maxRepReads", () => {
    expect(money([repCount(1, 20, 0)], 20)).toBeNull();
    expect(money([repCount(1, 21, 0)], 20)).toBe("weightArg");
    expect(money([repCount(1, 21, 0)])).toBeNull();
    expect(money([repSum(1_000, 500, 0)], 20)).toBeNull();
    const both = [repSum(1_000, 500, 0), repCount(1, 1, 0), all([0, 1])];
    expect(money(both, 20)).toBe("repReads");
    expect(money(both)).toBeNull();
  });

  it("reads each argument at its length, and no other", () => {
    expect(weight(repSum(1_000, 0, 0))).toBeNull();
    expect(weight(repCount(200, 2, 2))).toBeNull();
    expect(weight(node(N.TDH_SUM, [], new Array(17).fill(1)))).toBe("nodeOp");
    expect(weight(node(N.TDH_SUM, [], new Array(65).fill(1)))).toBe("nodeOp");
    expect(weight({ ...m(0), arg: "0xzz" })).toBe("nodeOp");
  });

  it.each([
    ["TDH share 1", tdhShare(1, 0, 0), null],
    ["TDH share 100%, capped at 100%", tdhShare(10_000, 10_000, 0), null],
    ["TDH share 0", tdhShare(0, 0, 0), "weightArg"],
    ["TDH share past 100%", tdhShare(10_001, 0, 0), "weightArg"],
    ["TDH share's cap past 100%", tdhShare(1, 10_001, 0), "weightArg"],
    ["TDH sum 1", tdhSum(1, 0, 0), null],
    ["TDH sum 0", tdhSum(0, 0, 0), "weightArg"],
    ["TDH sum's cap past 100%", tdhSum(1, 10_001, 0), "weightArg"],
    ["TDH sum's cap of 1", tdhSum(2, 5_000, 0), null],
    ["TDH sum's cap of 0", tdhSum(1, 5_000, 0), "weightArg"],
    ["TDH count 1 of 1", tdhCount(1, 1), null],
    ["TDH count of 0 TDH", tdhCount(0, 1), "weightArg"],
    ["TDH count of no one", tdhCount(1, 0), "weightArg"],
    ["Rep sum 1", repSum(1, 0, 0), null],
    ["Rep sum 0", repSum(0, 0, 0), "weightArg"],
    ["Rep sum's cap of 0", repSum(1, 5_000, 0), "weightArg"],
    ["Rep sum's cap past 100%", repSum(1, 10_001, 0), "weightArg"],
    ["Rep count 256", repCount(1, 256, 0), null],
    ["Rep count 257", repCount(1, 257, 0), "weightArg"],
    ["Rep count of no one", repCount(1, 0, 0), "weightArg"],
    ["Rep count of 0 Rep", repCount(0, 1, 0), "weightArg"],
    [
      "Rep sum with no category",
      {
        ...repSum(1, 0, 0),
        arg: hex([...new Array(32).fill(0), ...be(1, 8), ...be(0, 10)]),
      },
      "weightArg",
    ],
    [
      "Rep count with no category",
      {
        ...repCount(1, 1, 0),
        arg: hex([
          ...new Array(32).fill(0),
          ...be(1, 8),
          ...be(1, 4),
          ...be(0, 4),
        ]),
      },
      "weightArg",
    ],
    [
      "a weight node with an input",
      { ...tdhSum(0, 0, 0), inputs: [0] },
      "inputs",
    ],
  ] as const)("%s: %s", (_name, w, fault) => {
    expect(weight({ ...w, inputs: [...w.inputs] })).toBe(fault);
  });

  it.each([
    ["AFTER alone", [after(0n)], "holdsWithoutApproval"],
    [
      "AFTER the last ms alone",
      [after(2n ** 64n - 1n)],
      "holdsWithoutApproval",
    ],
    ["DELAY alone", [delay(48)], "holdsWithoutApproval"],
    [
      "a member or a time",
      [m(0), after(9n), any([0, 1])],
      "holdsWithoutApproval",
    ],
    ["a member and a time", [m(0), after(9n), all([0, 1])], null],
    ["TDH and a time", [tdhCount(1, 1), after(9n), all([0, 1])], null],
    [
      "256 Rep reads",
      [repSum(1_000, 500, 0), repCount(1, 236, 0), all([0, 1])],
      null,
    ],
    [
      "257 Rep reads",
      [repSum(1_000, 500, 0), repCount(1, 237, 0), all([0, 1])],
      "repReads",
    ],
    ["Rep sum over a cap of 30", [repSum(10_000, 30, 0)], "repReads"],
    [
      "two Rep counts of 200",
      [repCount(1, 200, 0), repCount(1, 200, 0), all([0, 1])],
      "repReads",
    ],
    ["one DELAY", [m(0), delay(1), all([0, 1])], null],
    ["two DELAYs", [m(0), delay(1), delay(2), all([0, 1, 2])], "delays"],
    ["a 336-hour DELAY", [m(0), delay(336), all([0, 1])], null],
    ["a 337-hour DELAY", [m(0), delay(337), all([0, 1])], "delayCap"],
  ] as const)("%s: %s", (_name, nodes, fault) => {
    expect(money([...nodes])).toBe(fault);
  });

  it("caps a DELAY only where the rule set does", () => {
    const body = policy(2, [m(0), delay(337), all([0, 1])], [m(0)]);
    expect(
      sharedPolicyFault(body, { ...SHARED_POLICY_RULES, delayCap: false })
    ).toBeNull();
  });
});

describe("the size limit", () => {
  it("takes 2,000 CE bytes and refuses 2,001", () => {
    const members = range(1, 17).map((i) => ({ kind: 1, id: wordOf(i) }));
    const rule = () => [
      ...range(0, 16).map(m),
      ...range(0, 15).map(() => k(1, range(0, 16))),
      any(range(16, 31)),
    ];
    let sized: Body = { version: 1, members, nodes: [] };
    for (const ruleClass of [1, 2, 3]) {
      sized = setRule(sized, ruleClass, rule());
    }
    const length = (body: Body) => encodeCe(SHARED_CREATE_BODY, body).length;
    expect(length(sized)).toBe(2_355);
    let cut = length(sized) - 2_000;
    sized.nodes
      .filter((n) => n.op === N.AT_LEAST)
      .forEach((n, i) => {
        if (i % 15 !== 0) {
          const take = Math.min(cut, 15);
          n.inputs = n.inputs.slice(0, 16 - take);
          cut -= take;
        }
      });
    expect(cut).toBe(0);
    expect(length(sized)).toBe(2_000);
    expect(sharedPolicyFault(sized)).toBeNull();
    const short = sized.nodes.find(
      (n) => n.op === N.AT_LEAST && n.inputs.length < 16
    ) as Node;
    short.inputs.push(range(0, 16).find((j) => !short.inputs.includes(j)) ?? 0);
    expect(length(sized)).toBe(2_001);
    expect(sharedPolicyFault(sized)).toBe("size");
  });
});

describe("a new shared wallet's members", () => {
  const word = (address: string): Hex =>
    `0x${"00".repeat(12)}${address.slice(2)}`;
  const body: Body = {
    ...policy(3, twoOfThree(), [m(0), m(1), m(2), k(3, [0, 1, 2])]),
    members: [WHO.P, WHO.B, WHO.R].map((a) => ({ kind: 1, id: word(a) })),
  };
  const facts = (wallet: string, proven: boolean, identity: string | null) =>
    ({ wallet, proven, identity }) satisfies WalletFacts;
  const IDENTITY = `0x${"1d".repeat(32)}`;
  const all3 = new Map([
    [WHO.P, facts(WHO.P, true, IDENTITY)],
    [WHO.B, facts(WHO.B, true, null)],
    [WHO.R, facts(WHO.R, false, null)],
  ]);
  const input = (more: Partial<SharedCreateInput>): SharedCreateInput => ({
    body,
    creator: facts(WHO.P, true, IDENTITY),
    facts: all3,
    ...more,
  });

  it("finds the first new member that has never signed, or isn't read", () => {
    expect(memberProof(body.members, all3)).toEqual({
      problem: "UNPROVEN",
      index: 2,
    });
    expect(memberProof(body.members, all3, [WHO.R])).toBeNull();
    const two = new Map([...all3].slice(0, 1));
    expect(memberProof(body.members, two)).toEqual({
      problem: "UNREAD",
      index: 1,
    });
  });

  it.each([
    ["the rules first", { body: { ...body, members: [] } }, "memberCount"],
    ["a creator not yet read", { creator: null }, "UNREAD"],
    [
      "a creator in no identity",
      { creator: facts(WHO.P, true, null) },
      "NO_IDENTITY",
    ],
    ["a member that has never signed", {}, "UNPROVEN"],
    [
      "every member proven",
      { facts: new Map([...all3, [WHO.R, facts(WHO.R, true, null)]]) },
      null,
    ],
  ] as const)("%s", (_name, more, problem) => {
    const given = input(more as Partial<SharedCreateInput>);
    expect(sharedCreateProblem(given)).toBe(problem);
    const refusal = sharedCreateRefusal(given);
    expect(refusal === null).toBe(problem === null);
    if (refusal !== null) {
      expect(messages[refusal.say.key]).toBeDefined();
    }
  });

  it("says which member, and how many members a shared wallet takes", () => {
    const unproven = sharedCreateRefusal(input({}));
    expect(unproven?.say.key).toBe("transactions.do.shared.unproven");
    expect(unproven?.member?.address).toBe(WHO.R);
    const count = sharedCreateRefusal(
      input({ body: { ...body, members: [] } })
    );
    expect(count).toEqual({
      say: {
        tone: "bad",
        key: "transactions.do.shared.refused.members",
        values: { count: 16 },
      },
      member: null,
    });
    expect(sharedCreateRefusal(input({ creator: null }))?.say.tone).toBe("dim");
  });

  it("has words for every fault", () => {
    const faults: SharedPolicyFault[] = [
      "version",
      "memberCount",
      "memberKind",
      "memberZero",
      "membersRepeat",
      "runs",
      "runLength",
      "classes",
      "nodeOp",
      "forwardInput",
      "repeatedInput",
      "inputs",
      "memberIndex",
      "atLeastK",
      "weightArg",
      "memberTwice",
      "depth",
      "unreachable",
      "proposalClass",
      "holdsWithoutApproval",
      "repReads",
      "delays",
      "delayCap",
      "weightNodes",
      "size",
    ];
    for (const fault of faults) {
      expect(messages[sharedPolicyFaultKey(fault)]).toBeDefined();
    }
  });

  it("says the rules' faults alone, for new rules or a recovery", () => {
    expect(sharedPolicyGuard(OK)).toBeNull();
    const twoWaits = policy(
      2,
      [m(0), delay(1), delay(2), all([0, 1, 2])],
      [m(0)]
    );
    expect(sharedPolicyGuard(twoWaits)).toEqual({
      tone: "bad",
      key: "transactions.do.shared.refused.oneWait",
    });
    expect(
      sharedPolicyGuard(OK, { ...SHARED_POLICY_RULES, maxSharedMembers: 2 })
    ).toEqual({
      tone: "bad",
      key: "transactions.do.shared.refused.members",
      values: { count: 2 },
    });
  });
});

describe("a wallet's facts, as read", () => {
  it("reads a proven wallet and its identity, and nothing in part", () => {
    const data = {
      wallet: WHO.P,
      proven: true,
      boundTo: `0x${"1D".repeat(32)}`,
    };
    expect(walletFactsOf(data)).toEqual({
      wallet: WHO.P,
      proven: true,
      identity: `0x${"1d".repeat(32)}`,
    });
    expect(walletFactsOf({ ...data, boundTo: null })?.identity).toBeNull();
    for (const broken of [
      { ...data, proven: "yes" },
      { ...data, boundTo: "0x1d" },
      { ...data, wallet: "0x12" },
      null,
    ]) {
      expect(walletFactsOf(broken)).toBeNull();
    }
  });
});
