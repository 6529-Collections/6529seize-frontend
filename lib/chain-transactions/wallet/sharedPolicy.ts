import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { encodeCe } from "@/lib/chain/codec/ce";
import type { SharedCreateBody } from "@/lib/chain/codec/sharedOps";
import { SHARED_CREATE_BODY } from "@/lib/chain/codec/sharedOps";
import type { Say } from "@/lib/chain-transactions/send";

import { memberName } from "./members";
import { runsOf, wordAddress } from "./policyCheck";
import { MEMBER_KIND, RULE_CLASS } from "./policyRules";
import type { RuleMember, RuleNode } from "./policyRules";
import type { WalletFacts } from "./shared";

/**
 * A shared wallet's rules, Policy version 1, checked as the 6529 chain
 * checks them before anything else (chain-tx `shared.rs`, `Policy::check`
 * and `check_limits` with version 1's limits, and `delay_cap.rs`), and
 * the members a new shared wallet's creator adds, as SHARED_CREATE's
 * handler checks them (chain-exec `policy.rs`, `shared_create` and
 * `check_members`). SHARED_CREATE's body, and a shared wallet's
 * POLICY_SET and RECOVERY_START at opVersion 1, carry these rules.
 *
 * A shared wallet's members are wallets alone. Its rules are one for
 * payments, one for changing the rules, and one for a recovery if it has
 * one. Unlike a wallet's own rules, the rule for payments can also wait
 * for a time, or count the TDH or Rep of the members who approve, in
 * which case payments go by proposal.
 */

/** Policy version 1's fixed limits. */
export const SHARED_POLICY_LIMITS = {
  VERSION: 1,
  RUN_NODES: 32,
  DEPTH: 4,
  WEIGHT_NODES: 8,
  /** A DELAY node's longest wait, in hours: 14 days. */
  DELAY_HOURS: 336,
  /** The rules' CE bytes at most. */
  BYTES: 2_000,
} as const;

/** The rule set's figures the check reads. */
export interface SharedPolicyRules {
  /** `maxSharedMembers`, from 1 to 16. */
  readonly maxSharedMembers: number;
  /** `maxRepReads`: the most approvers one rule's Rep nodes count. */
  readonly maxRepReads: number;
  /** Whether DELAY nodes are capped, as from rule version 12. */
  readonly delayCap: boolean;
}

/**
 * The figures the rule sets in force set. GET /v1/ops doesn't serve the
 * first two, so a change to them reaches the page in a release.
 */
export const SHARED_POLICY_RULES: SharedPolicyRules = {
  maxSharedMembers: 16,
  maxRepReads: 256,
  delayCap: true,
};

/** A shared wallet's node operations (chain-tx `shared.rs` `node`). */
export const SHARED_NODE = {
  MEMBER: 1,
  ALL: 2,
  ANY: 3,
  AT_LEAST: 4,
  AFTER: 5,
  DELAY: 6,
  TDH_SUM: 16,
  TDH_SHARE: 17,
  TDH_COUNT: 18,
  REP_SUM: 19,
  REP_COUNT: 20,
} as const;

const N = SHARED_NODE;

/** Each defined operation's argument length; any other op is reserved. */
const ARG_LENGTH: ReadonlyMap<number, number> = new Map([
  [N.MEMBER, 1],
  [N.ALL, 0],
  [N.ANY, 0],
  [N.AT_LEAST, 1],
  [N.AFTER, 8],
  [N.DELAY, 4],
  [N.TDH_SUM, 18],
  [N.TDH_SHARE, 12],
  [N.TDH_COUNT, 12],
  [N.REP_SUM, 50],
  [N.REP_COUNT, 48],
]);

const GROUPS: readonly number[] = [N.ALL, N.ANY, N.AT_LEAST];

const WEIGHTS: readonly number[] = [
  N.TDH_SUM,
  N.TDH_SHARE,
  N.TDH_COUNT,
  N.REP_SUM,
  N.REP_COUNT,
];

/** A node that reads a proposal: a time or a weight. */
const readsProposal = (op: number) =>
  op === N.AFTER || op === N.DELAY || WEIGHTS.includes(op);

/** The classes Policy version 1 takes. */
const CLASSES: readonly number[] = [
  RULE_CLASS.MONEY,
  RULE_CLASS.POLICY,
  RULE_CLASS.RECOVERY,
];

/**
 * Why the chain refuses a shared wallet's rules (0x010D, detail 0), in
 * the chain's order:
 * - `version`, then the members: `memberCount`, `memberKind`,
 *   `memberZero`, `membersRepeat` (1 to `maxSharedMembers` wallets by a
 *   non-zero address word, none twice);
 * - the classes: `runs`, `runLength`, `classes` (one run of at most 32
 *   nodes per class, ascending, MONEY and POLICY among them, none past
 *   RECOVERY);
 * - each node: `nodeOp`, `forwardInput`, `repeatedInput`, `inputs`,
 *   `memberIndex`, `atLeastK`, `weightArg` (a defined op with its
 *   argument's length, inputs that are earlier nodes once each, inputs on
 *   groups only, a member index in the list, AT_LEAST's count from 1 to
 *   its inputs, and a weight node's figures within 1.12's limits);
 * - then each rule: `memberTwice`, `depth`, `unreachable`,
 *   `proposalClass`, `holdsWithoutApproval`, `repReads`, `delays`,
 *   `delayCap` (each member named once, at most 4 deep, every node read
 *   by the root, time and weight nodes in MONEY only, never met with no
 *   approval, Rep reads within `maxRepReads`, one DELAY of 336 hours at
 *   most);
 * - then `weightNodes` (8 in all) and `size` (2,000 bytes).
 */
export type SharedPolicyFault =
  | "version"
  | "memberCount"
  | "memberKind"
  | "memberZero"
  | "membersRepeat"
  | "runs"
  | "runLength"
  | "classes"
  | "nodeOp"
  | "forwardInput"
  | "repeatedInput"
  | "inputs"
  | "memberIndex"
  | "atLeastK"
  | "weightArg"
  | "memberTwice"
  | "depth"
  | "unreachable"
  | "proposalClass"
  | "holdsWithoutApproval"
  | "repReads"
  | "delays"
  | "delayCap"
  | "weightNodes"
  | "size";

const ZERO_WORD = `0x${"0".repeat(64)}`;

/** An argument's bytes; null when it isn't whole bytes of hex. */
function bytesOf(arg: string): number[] | null {
  if (!/^0x[0-9a-fA-F]*$/.test(arg) || arg.length % 2 !== 0) {
    return null;
  }
  const out: number[] = [];
  for (let i = 2; i < arg.length; i += 2) {
    out.push(Number.parseInt(arg.slice(i, i + 2), 16));
  }
  return out;
}

/** Bytes `from` to `to` of an argument, big-endian. */
const uint = (arg: readonly number[], from: number, to: number): bigint =>
  arg.slice(from, to).reduce((n, b) => (n << 8n) | BigInt(b), 0n);

const BPS = 10_000n;

/** A cap of `capBps` of `min`: none, or at least 1 within 100%. */
const capped = (min: bigint, capBps: bigint) =>
  capBps <= BPS && (capBps === 0n || min * capBps >= BPS);

/** A Rep node's category: not the zero word. */
const hasCategory = (arg: readonly number[]) =>
  arg.slice(0, 32).some((b) => b !== 0);

/** 1.12's limits on a weight node's figures; true for any other node. */
function weightArgOk(
  op: number,
  arg: readonly number[],
  maxRepReads: number
): boolean {
  switch (op) {
    case N.TDH_SUM: {
      const min = uint(arg, 0, 8);
      return min >= 1n && capped(min, uint(arg, 8, 10));
    }
    case N.TDH_SHARE: {
      const bps = uint(arg, 0, 2);
      return bps >= 1n && bps <= BPS && uint(arg, 2, 4) <= BPS;
    }
    case N.TDH_COUNT:
      return uint(arg, 0, 8) >= 1n && uint(arg, 8, 12) >= 1n;
    case N.REP_SUM: {
      const min = uint(arg, 32, 40);
      return hasCategory(arg) && min >= 1n && capped(min, uint(arg, 40, 42));
    }
    case N.REP_COUNT: {
      const k = uint(arg, 40, 44);
      return (
        hasCategory(arg) &&
        uint(arg, 32, 40) >= 1n &&
        k >= 1n &&
        k <= BigInt(maxRepReads)
      );
    }
    default:
      return true;
  }
}

/**
 * The most approvers carrying out a proposal lists for a node: REP_COUNT's
 * k; REP_SUM's min over its cap, rounded up, or 1 with no cap; else none.
 */
function repNeed(op: number, arg: readonly number[]): bigint {
  if (op === N.REP_COUNT) {
    return uint(arg, 40, 44);
  }
  if (op !== N.REP_SUM) {
    return 0n;
  }
  const min = uint(arg, 32, 40);
  const capBps = uint(arg, 40, 42);
  const cap = (min * capBps) / BPS;
  return capBps !== 0n && cap !== 0n ? (min + cap - 1n) / cap : 1n;
}

/**
 * Whether a rule is met with no approval: every member and weight node
 * false, every time node true.
 */
function metWithNoApproval(
  run: readonly RuleNode[],
  args: readonly (readonly number[])[]
): boolean {
  const value: boolean[] = [];
  for (const [i, node] of run.entries()) {
    const input = (j: number) => j < i && value[j] === true;
    const count = node.inputs.filter(input).length;
    switch (node.op) {
      case N.ALL:
        value.push(count === node.inputs.length);
        break;
      case N.ANY:
        value.push(count > 0);
        break;
      case N.AT_LEAST:
        value.push(count >= (args[i]?.[0] ?? 0));
        break;
      default:
        value.push(node.op === N.AFTER || node.op === N.DELAY);
    }
  }
  return value.at(-1) ?? false;
}

/** The root's depth: 1 for a leaf, else 1 more than its deepest input. */
function rootDepth(run: readonly RuleNode[]): number {
  const depth: number[] = [];
  for (const node of run) {
    depth.push(1 + Math.max(0, ...node.inputs.map((j) => depth[j] ?? 1)));
  }
  return depth.at(-1) ?? 0;
}

/** Whether the root reads every node of the run. */
function allReached(run: readonly RuleNode[]): boolean {
  const reached = new Set<number>();
  const next = [run.length - 1];
  while (next.length > 0) {
    const i = next.pop() as number;
    if (!reached.has(i)) {
      reached.add(i);
      next.push(...(run[i]?.inputs ?? []));
    }
  }
  return reached.size === run.length;
}

/** A node's fault; null when none. */
function nodeFault(
  node: RuleNode,
  i: number,
  arg: readonly number[] | null,
  memberCount: number,
  rules: SharedPolicyRules
): SharedPolicyFault | null {
  if (arg === null || ARG_LENGTH.get(node.op) !== arg.length) {
    return "nodeOp";
  }
  if (node.inputs.some((j) => j >= i)) {
    return "forwardInput";
  }
  if (new Set(node.inputs).size !== node.inputs.length) {
    return "repeatedInput";
  }
  if (GROUPS.includes(node.op) === (node.inputs.length === 0)) {
    return "inputs";
  }
  const k = arg[0] ?? 0;
  if (node.op === N.MEMBER && k >= memberCount) {
    return "memberIndex";
  }
  if (node.op === N.AT_LEAST && (k < 1 || k > node.inputs.length)) {
    return "atLeastK";
  }
  return weightArgOk(node.op, arg, rules.maxRepReads) ? null : "weightArg";
}

/** A run's fault, node by node and then as a rule; null when none. */
function runFault(
  run: readonly RuleNode[],
  memberCount: number,
  rules: SharedPolicyRules
): SharedPolicyFault | null {
  const args: number[][] = [];
  for (const [i, node] of run.entries()) {
    const arg = bytesOf(node.arg);
    const fault = nodeFault(node, i, arg, memberCount, rules);
    if (fault !== null || arg === null) {
      return fault ?? "nodeOp";
    }
    args.push(arg);
  }
  const named = run.flatMap((node, i) =>
    node.op === N.MEMBER ? [args[i]?.[0]] : []
  );
  if (new Set(named).size !== named.length) {
    return "memberTwice";
  }
  if (rootDepth(run) > SHARED_POLICY_LIMITS.DEPTH) {
    return "depth";
  }
  if (!allReached(run)) {
    return "unreachable";
  }
  if (
    run[0]?.class !== RULE_CLASS.MONEY &&
    run.some((node) => readsProposal(node.op))
  ) {
    return "proposalClass";
  }
  if (metWithNoApproval(run, args)) {
    return "holdsWithoutApproval";
  }
  const reads = run.reduce(
    (sum, node, i) => sum + repNeed(node.op, args[i] ?? []),
    0n
  );
  if (reads > BigInt(rules.maxRepReads)) {
    return "repReads";
  }
  const delays = run.flatMap((node, i) =>
    node.op === N.DELAY ? [uint(args[i] ?? [], 0, 4)] : []
  );
  if (delays.length > 1) {
    return "delays";
  }
  const cap = BigInt(SHARED_POLICY_LIMITS.DELAY_HOURS);
  return rules.delayCap && delays.some((hours) => hours > cap)
    ? "delayCap"
    : null;
}

/** The members' fault, in the chain's order; null when none. */
function membersFault(
  members: SharedCreateBody["members"],
  maxMembers: number
): SharedPolicyFault | null {
  if (members.length === 0 || members.length > maxMembers) {
    return "memberCount";
  }
  if (
    members.some((m) => m.kind !== MEMBER_KIND.WALLET || !wordAddress(m.id))
  ) {
    return "memberKind";
  }
  if (members.some((m) => m.id.toLowerCase() === ZERO_WORD)) {
    return "memberZero";
  }
  const ids = members.map((m) => m.id.toLowerCase());
  return new Set(ids).size === ids.length ? null : "membersRepeat";
}

/**
 * Why the chain would refuse a shared wallet's rules before anything
 * else; null when it takes them.
 */
export function sharedPolicyFault(
  body: SharedCreateBody,
  rules: SharedPolicyRules = SHARED_POLICY_RULES
): SharedPolicyFault | null {
  if (body.version !== SHARED_POLICY_LIMITS.VERSION) {
    return "version";
  }
  const members = membersFault(body.members, rules.maxSharedMembers);
  if (members !== null) {
    return members;
  }
  const runs = runsOf(body.nodes);
  const classes = runs.map((run) => run[0]?.class ?? 0);
  if (classes.some((c, i) => i > 0 && (classes[i - 1] ?? 0) >= c)) {
    return "runs";
  }
  if (runs.some((run) => run.length > SHARED_POLICY_LIMITS.RUN_NODES)) {
    return "runLength";
  }
  if (
    !classes.every((c) => CLASSES.includes(c)) ||
    !classes.includes(RULE_CLASS.MONEY) ||
    !classes.includes(RULE_CLASS.POLICY)
  ) {
    return "classes";
  }
  for (const run of runs) {
    const fault = runFault(run, body.members.length, rules);
    if (fault !== null) {
      return fault;
    }
  }
  const weights = body.nodes.filter((node) => WEIGHTS.includes(node.op));
  if (weights.length > SHARED_POLICY_LIMITS.WEIGHT_NODES) {
    return "weightNodes";
  }
  try {
    return encodeCe(SHARED_CREATE_BODY, body).length >
      SHARED_POLICY_LIMITS.BYTES
      ? "size"
      : null;
  } catch {
    return "size";
  }
}

/** The words a fault is said in, by what a person changes. */
const FAULT_WORDS: Readonly<Record<SharedPolicyFault, string>> = {
  version: "shape",
  memberCount: "members",
  memberKind: "members",
  memberZero: "members",
  membersRepeat: "members",
  runs: "classes",
  runLength: "tooLarge",
  classes: "classes",
  nodeOp: "shape",
  forwardInput: "shape",
  repeatedInput: "shape",
  inputs: "shape",
  memberIndex: "shape",
  atLeastK: "shape",
  weightArg: "weightFigures",
  memberTwice: "namedTwice",
  depth: "tooDeep",
  unreachable: "shape",
  proposalClass: "onlyPayments",
  holdsWithoutApproval: "noApproval",
  repReads: "repReads",
  delays: "oneWait",
  delayCap: "waitTooLong",
  weightNodes: "weightNodes",
  size: "tooLarge",
};

export const sharedPolicyFaultKey = (fault: SharedPolicyFault): MessageKey =>
  `transactions.do.shared.refused.${FAULT_WORDS[fault]}` as MessageKey;

/** Why one of the members can't be added yet, and which. */
export interface MemberProof {
  /** UNPROVEN: it has never signed; UNREAD: the page hasn't read it yet. */
  readonly problem: "UNPROVEN" | "UNREAD";
  readonly index: number;
}

/**
 * The first member, in list order, that the rules add and that hasn't
 * signed on the 6529 chain (0x2206 MEMBER_UNPROVEN), or that the page
 * hasn't read; null when every new member is proven. `kept` are the
 * addresses the rules in force name already, which need no proof.
 */
export function memberProof(
  members: SharedCreateBody["members"],
  facts: ReadonlyMap<string, WalletFacts>,
  kept: readonly string[] = []
): MemberProof | null {
  for (const [index, member] of members.entries()) {
    const wallet = wordAddress(member.id);
    if (wallet === null || kept.includes(wallet)) {
      continue;
    }
    const read = facts.get(wallet);
    if (read === undefined) {
      return { problem: "UNREAD", index };
    }
    if (!read.proven) {
      return { problem: "UNPROVEN", index };
    }
  }
  return null;
}

/** A new shared wallet, as the page holds it before signing. */
export interface SharedCreateInput {
  readonly body: SharedCreateBody;
  /** The signing wallet's facts; null until read. */
  readonly creator: WalletFacts | null;
  /** Each member wallet's facts, by lowercase address, as read. */
  readonly facts: ReadonlyMap<string, WalletFacts>;
  readonly rules?: SharedPolicyRules;
}

/**
 * What the chain would refuse first: the rules (step 6); a creator that
 * isn't an identity's wallet, since a shared wallet is created for an
 * identity; a member that has never signed (0x2206). UNREAD while a
 * wallet it names isn't read yet.
 */
export type SharedCreateProblem =
  | SharedPolicyFault
  | "NO_IDENTITY"
  | "UNPROVEN"
  | "UNREAD";

interface SharedCreateFound {
  readonly problem: SharedCreateProblem;
  readonly index: number | null;
}

function sharedCreateFound(input: SharedCreateInput): SharedCreateFound | null {
  const fault = sharedPolicyFault(input.body, input.rules);
  if (fault !== null) {
    return { problem: fault, index: null };
  }
  if (input.creator === null) {
    return { problem: "UNREAD", index: null };
  }
  if (input.creator.identity === null) {
    return { problem: "NO_IDENTITY", index: null };
  }
  return memberProof(input.body.members, input.facts);
}

export const sharedCreateProblem = (
  input: SharedCreateInput
): SharedCreateProblem | null => sharedCreateFound(input)?.problem ?? null;

/**
 * A new shared wallet's first problem in the do screen's words, with the
 * member it names, if any; null when the chain would take it.
 */
export function sharedCreateRefusal(input: SharedCreateInput): {
  readonly say: Say;
  readonly member: RuleMember | null;
} | null {
  const found = sharedCreateFound(input);
  if (found === null) {
    return null;
  }
  const { problem, index } = found;
  if (problem === "UNREAD") {
    return {
      say: { tone: "dim", key: "transactions.do.shared.unread" },
      member: null,
    };
  }
  if (problem === "NO_IDENTITY") {
    return {
      say: { tone: "bad", key: "transactions.do.shared.noIdentity" },
      member: null,
    };
  }
  if (problem === "UNPROVEN") {
    const id = input.body.members[index ?? 0]?.id ?? "";
    return {
      say: { tone: "bad", key: "transactions.do.shared.unproven" },
      member: {
        index: index ?? 0,
        kind: MEMBER_KIND.WALLET,
        address: wordAddress(id),
      },
    };
  }
  return {
    say: faultSay(problem, input.rules ?? SHARED_POLICY_RULES),
    member: null,
  };
}

/** The do screen's words for a new shared wallet's first problem. */
export function sharedCreateGuard(
  locale: SupportedLocale,
  input: SharedCreateInput
): Say | null {
  const refusal = sharedCreateRefusal(input);
  if (refusal === null) {
    return null;
  }
  const { say, member } = refusal;
  return member === null
    ? say
    : { ...say, values: { member: memberName(locale, member) } };
}

function faultSay(fault: SharedPolicyFault, rules: SharedPolicyRules): Say {
  const key = sharedPolicyFaultKey(fault);
  return FAULT_WORDS[fault] === "members"
    ? { tone: "bad", key, values: { count: rules.maxSharedMembers } }
    : { tone: "bad", key };
}

/**
 * The do screen's words for a shared wallet's rules alone: new rules or a
 * recovery its members propose, or sign together.
 */
export function sharedPolicyGuard(
  body: SharedCreateBody,
  rules: SharedPolicyRules = SHARED_POLICY_RULES
): Say | null {
  const fault = sharedPolicyFault(body, rules);
  return fault === null ? null : faultSay(fault, rules);
}
