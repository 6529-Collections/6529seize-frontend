import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { encodeCe } from "@/lib/chain/codec/ce";
import type { PolicySet2Body } from "@/lib/chain/codec/walletOps";
import { POLICY_SET_2 } from "@/lib/chain/codec/walletOps";

import { evaluate, MEMBER_KIND, meets, RULE_CLASS, runOf } from "./policyRules";
import type { RuleMember, RuleNode } from "./policyRules";
import type { WalletPolicyRead } from "./walletRules";

/**
 * A wallet's rules as a body to sign carries them, checked as the 6529
 * chain checks them before anything else (chain-tx `wallet_rules.rs`,
 * `WalletPolicy::check`, over `shared.rs`'s `check_limits` with Policy
 * version 2's limits), and compared with the rules in force as the chain
 * compares them to decide whether a change applies at once
 * (`wallet_rules::strengthens` over `shared::strengthening`).
 */

/** Policy version 2's limits (chain-tx `wallet_rules.rs`, `shared.rs`). */
export const WALLET_POLICY_LIMITS = {
  VERSION: 2,
  MEMBERS: 16,
  RUN_NODES: 32,
  DEPTH: 4,
  /** `dailyLimit` stays below 2^96 base units. */
  DAILY_LIMIT_BOUND: 2n ** 96n,
  MIN_RECOVERY_DAYS: 2,
  MAX_RECOVERY_DAYS: 30,
  /** `soloStop` for no member. */
  SOLO_STOP_NONE: 255,
  /** The body's CE bytes at most. */
  BYTES: 1_750,
} as const;

const NODE = { MEMBER: 1, ALL: 2, ANY: 3, AT_LEAST: 4 } as const;

/** The classes a Policy version 2 takes: MONEY to STOP. */
const CLASSES: readonly number[] = Object.values(RULE_CLASS);

/** The member kinds a Policy version 2 takes; 2 and 4 are reserved. */
const KINDS: readonly number[] = [MEMBER_KIND.WALLET, MEMBER_KIND.HELPER];

/**
 * Why the chain refuses a body's rules (0x010D, detail 0), in the chain's
 * order, one name per check:
 * - `version`: not version 2;
 * - `memberCount`, `memberKind`, `memberZero`, `membersRepeat`: 1 to 16
 *   members, each a wallet or a helper by a non-zero address word, none
 *   twice;
 * - `runs`, `runLength`, `classes`: one run of nodes per class, ascending,
 *   at most 32 nodes each, MONEY and POLICY among them, none past STOP;
 * - `nodeOp`, `forwardInput`, `repeatedInput`, `inputs`, `memberIndex`,
 *   `atLeastK`: a node not MEMBER, ALL, ANY or AT_LEAST with its
 *   argument (direct mode, Policy version 2's only), an input not an
 *   earlier node, one input twice, a group with no inputs or a member
 *   with some, a member index past the list, AT_LEAST's count not from 1
 *   to its inputs;
 * - `memberTwice`, `depth`, `unreachable`: a rule naming a member twice,
 *   deeper than 4 from its root, or with a node its root never reads;
 * - `dailyLimit`, `recoveryDelay`: below 2^96, and from 2 to 30 days;
 * - `helperInMoney`, `policyNeedsHelper`, `soloStop`: no helper in the
 *   MONEY or EVERYDAY rule, the POLICY rule met by the other members
 *   together, and `soloStop` none or a member that is not a helper;
 * - `size`: at most 1,750 bytes.
 */
export type WalletPolicyFault =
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
  | "memberTwice"
  | "depth"
  | "unreachable"
  | "dailyLimit"
  | "recoveryDelay"
  | "helperInMoney"
  | "policyNeedsHelper"
  | "soloStop"
  | "size";

const ADDRESS_WORD = /^0x0{24}([0-9a-f]{40})$/;
const ZERO_WORD = `0x${"0".repeat(64)}`;

/** The address an address word names, lowercase; null for any other id. */
export function wordAddress(id: string): string | null {
  const match = ADDRESS_WORD.exec(id.toLowerCase());
  return match?.[1] === undefined ? null : `0x${match[1]}`;
}

/** A node argument's bytes. */
function argBytes(arg: string): number[] {
  const out: number[] = [];
  for (let i = 2; i + 1 < arg.length; i += 2) {
    out.push(Number.parseInt(arg.slice(i, i + 2), 16));
  }
  return out;
}

/** The runs of the node list, in order: one per class in a valid body. */
export function runsOf(nodes: readonly RuleNode[]): RuleNode[][] {
  const runs: RuleNode[][] = [];
  for (const node of nodes) {
    const last = runs.at(-1);
    if (last?.[0]?.class === node.class) {
      last.push(node);
    } else {
      runs.push([node]);
    }
  }
  return runs;
}

/** The argument length a node takes, by its op; null for an op rules don't use. */
function argLength(op: number): number | null {
  if (op === NODE.MEMBER || op === NODE.AT_LEAST) {
    return 1;
  }
  return op === NODE.ALL || op === NODE.ANY ? 0 : null;
}

/** A node's own fault, at index `i` of its run; null when none. */
function nodeFault(
  node: RuleNode,
  i: number,
  memberCount: number
): WalletPolicyFault | null {
  const arg = argBytes(node.arg);
  const want = argLength(node.op);
  if (want === null || arg.length !== want) {
    return "nodeOp";
  }
  if (node.inputs.some((j) => j >= i)) {
    return "forwardInput";
  }
  if (new Set(node.inputs).size !== node.inputs.length) {
    return "repeatedInput";
  }
  const leaf = node.op === NODE.MEMBER;
  if (leaf !== (node.inputs.length === 0)) {
    return "inputs";
  }
  const k = arg[0] ?? 0;
  if (leaf && k >= memberCount) {
    return "memberIndex";
  }
  if (node.op === NODE.AT_LEAST && (k < 1 || k > node.inputs.length)) {
    return "atLeastK";
  }
  return null;
}

/** Whether every node of a run feeds its last one. */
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

/** A run's fault, node by node, in the chain's order; null when none. */
function runFault(
  run: readonly RuleNode[],
  memberCount: number
): WalletPolicyFault | null {
  for (const [i, node] of run.entries()) {
    const fault = nodeFault(node, i, memberCount);
    if (fault !== null) {
      return fault;
    }
  }
  const named = run
    .filter((node) => node.op === NODE.MEMBER)
    .map((node) => argBytes(node.arg)[0]);
  if (new Set(named).size !== named.length) {
    return "memberTwice";
  }
  const depth: number[] = [];
  for (const node of run) {
    depth.push(1 + Math.max(0, ...node.inputs.map((j) => depth[j] ?? 1)));
  }
  if ((depth.at(-1) ?? 0) > WALLET_POLICY_LIMITS.DEPTH) {
    return "depth";
  }
  return allReached(run) ? null : "unreachable";
}

/**
 * The runs' fault before their nodes': classes out of order, a run too
 * long, or a class unknown or missing; null when none.
 */
function classesFault(
  runs: readonly (readonly RuleNode[])[]
): WalletPolicyFault | null {
  const classes = runs.map((run) => run[0]?.class ?? 0);
  if (classes.some((c, i) => i > 0 && (classes[i - 1] ?? 0) >= c)) {
    return "runs";
  }
  if (runs.some((run) => run.length > WALLET_POLICY_LIMITS.RUN_NODES)) {
    return "runLength";
  }
  if (
    !classes.every((c) => CLASSES.includes(c)) ||
    !classes.includes(RULE_CLASS.MONEY) ||
    !classes.includes(RULE_CLASS.POLICY)
  ) {
    return "classes";
  }
  return null;
}

/** The members' fault, in the chain's order; null when none. */
function membersFault(
  members: PolicySet2Body["members"]
): WalletPolicyFault | null {
  if (members.length === 0 || members.length > WALLET_POLICY_LIMITS.MEMBERS) {
    return "memberCount";
  }
  if (members.some((m) => !KINDS.includes(m.kind) || !wordAddress(m.id))) {
    return "memberKind";
  }
  if (members.some((m) => m.id.toLowerCase() === ZERO_WORD)) {
    return "memberZero";
  }
  const ids = members.map((m) => m.id.toLowerCase());
  return new Set(ids).size === ids.length ? null : "membersRepeat";
}

/** The set of every member that is not a helper, bit i for member i. */
function nonHelpers(members: readonly { readonly kind: number }[]): number {
  return members
    .slice(0, WALLET_POLICY_LIMITS.MEMBERS)
    .reduce(
      (set, m, i) => (m.kind === MEMBER_KIND.HELPER ? set : set | (1 << i)),
      0
    );
}

/**
 * Why the chain would refuse a body's rules before anything else; null
 * when it takes them. POLICY_SET's and RECOVERY_START's rules both.
 */
export function walletPolicyFault(
  body: PolicySet2Body
): WalletPolicyFault | null {
  if (body.version !== WALLET_POLICY_LIMITS.VERSION) {
    return "version";
  }
  const members = membersFault(body.members);
  if (members !== null) {
    return members;
  }
  const runs = runsOf(body.nodes);
  const classes = classesFault(runs);
  if (classes !== null) {
    return classes;
  }
  for (const run of runs) {
    const fault = runFault(run, body.members.length);
    if (fault !== null) {
      return fault;
    }
  }
  if (body.dailyLimit >= WALLET_POLICY_LIMITS.DAILY_LIMIT_BOUND) {
    return "dailyLimit";
  }
  if (
    body.recoveryDelayDays < WALLET_POLICY_LIMITS.MIN_RECOVERY_DAYS ||
    body.recoveryDelayDays > WALLET_POLICY_LIMITS.MAX_RECOVERY_DAYS
  ) {
    return "recoveryDelay";
  }
  const isHelper = (k: number) => body.members[k]?.kind === MEMBER_KIND.HELPER;
  const paying: readonly number[] = [RULE_CLASS.MONEY, RULE_CLASS.EVERYDAY];
  if (
    body.nodes.some(
      (node) =>
        node.op === NODE.MEMBER &&
        paying.includes(node.class) &&
        isHelper(argBytes(node.arg)[0] ?? -1)
    )
  ) {
    return "helperInMoney";
  }
  if (!meets(body.nodes, RULE_CLASS.POLICY, nonHelpers(body.members))) {
    return "policyNeedsHelper";
  }
  const solo = body.soloStop;
  if (
    solo !== WALLET_POLICY_LIMITS.SOLO_STOP_NONE &&
    (solo >= body.members.length || isHelper(solo))
  ) {
    return "soloStop";
  }
  try {
    return encodeCe(POLICY_SET_2.body, body).length > WALLET_POLICY_LIMITS.BYTES
      ? "size"
      : null;
  } catch {
    return "size";
  }
}

/** The words a fault is said in: the do screen's, by what a person changes. */
const FAULT_WORDS: Readonly<Record<WalletPolicyFault, string>> = {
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
  memberTwice: "namedTwice",
  depth: "tooDeep",
  unreachable: "shape",
  dailyLimit: "dailyLimit",
  recoveryDelay: "recoveryDays",
  helperInMoney: "helperPays",
  policyNeedsHelper: "helperNeeded",
  soloStop: "soloStop",
  size: "tooLarge",
};

export const walletPolicyFaultKey = (fault: WalletPolicyFault): MessageKey =>
  `transactions.do.rules.refused.${FAULT_WORDS[fault]}` as MessageKey;

/** A body's rules as GET /v1/wallets/{wallet} serves rules. */
export function policyReadOf(body: PolicySet2Body): WalletPolicyRead {
  return {
    members: body.members.map(
      (m, index): RuleMember => ({
        index,
        kind: m.kind,
        address: wordAddress(m.id),
      })
    ),
    nodes: body.nodes.map(
      (node): RuleNode => ({
        class: node.class,
        op: node.op,
        inputs: [...node.inputs],
        arg: node.arg.toLowerCase(),
      })
    ),
    dailyLimit: body.dailyLimit,
    recoveryDelayDays: body.recoveryDelayDays,
    soloStop:
      body.soloStop === WALLET_POLICY_LIMITS.SOLO_STOP_NONE
        ? null
        : body.soloStop,
  };
}

/**
 * The rules in force as a body, to start a change from: null when a
 * member's id is no address, which the read can't give back.
 */
export function policyBodyOf(policy: WalletPolicyRead): PolicySet2Body | null {
  const members: PolicySet2Body["members"][number][] = [];
  for (const member of policy.members) {
    if (member.address === null) {
      return null;
    }
    members.push({
      kind: member.kind,
      id: `0x${"0".repeat(24)}${member.address.slice(2).toLowerCase()}`,
    });
  }
  return {
    version: WALLET_POLICY_LIMITS.VERSION,
    members,
    nodes: policy.nodes.map((node) => ({
      class: node.class,
      op: node.op,
      inputs: [...node.inputs],
      arg: node.arg as PolicySet2Body["nodes"][number]["arg"],
    })),
    dailyLimit: policy.dailyLimit,
    recoveryDelayDays: policy.recoveryDelayDays,
    soloStop: policy.soloStop ?? WALLET_POLICY_LIMITS.SOLO_STOP_NONE,
  };
}

const sameMember = (a: RuleMember | undefined, b: RuleMember | undefined) =>
  a !== undefined &&
  b !== undefined &&
  a.address !== null &&
  a.address === b.address &&
  a.kind === b.kind;

const isPlain = (run: readonly RuleNode[]) =>
  run.every((node) => node.op >= NODE.MEMBER && node.op <= NODE.AT_LEAST);

const sameNodes = (a: readonly RuleNode[], b: readonly RuleNode[]) =>
  a.length === b.length &&
  a.every((node, i) => {
    const other = b[i];
    return (
      other?.class === node.class &&
      node.op === other.op &&
      node.arg.toLowerCase() === other.arg.toLowerCase() &&
      node.inputs.length === other.inputs.length &&
      node.inputs.every((j, x) => other.inputs[x] === j)
    );
  });

/** The classes with a rule, ascending, each once. */
const classesOf = (nodes: readonly RuleNode[]) =>
  [...new Set(nodes.map((node) => node.class))].sort((a, b) => a - b);

/**
 * Whether the daily limit isn't raised, the recovery's wait is the same,
 * and the member who can stop a recovery alone is none or the same one.
 */
function sameFigures(old: WalletPolicyRead, next: WalletPolicyRead): boolean {
  if (
    next.dailyLimit > old.dailyLimit ||
    next.recoveryDelayDays !== old.recoveryDelayDays
  ) {
    return false;
  }
  return (
    next.soloStop === null ||
    (old.soloStop !== null &&
      sameMember(next.members[next.soloStop], old.members[old.soloStop]))
  );
}

/** Whether the same classes have rules in both. */
function sameClasses(
  old: readonly RuleNode[],
  next: readonly RuleNode[]
): boolean {
  const before = classesOf(old);
  const after = classesOf(next);
  return (
    before.length === after.length && before.every((c, i) => after[i] === c)
  );
}

/** A set of new members as the old members' set, bit i for member i. */
function oldSetOf(set: number, toOld: readonly number[]): number {
  let oldSet = 0;
  for (let i = 0; i < toOld.length; i += 1) {
    if (((set >> i) & 1) === 1) {
      oldSet |= 1 << (toOld[i] ?? 0);
    }
  }
  return oldSet;
}

/**
 * Whether a class's new rule holds only for sets of members that met the
 * old one. A rule with weight or time nodes has to be the same rule, its
 * members the same.
 */
function ruleStrengthens(
  old: WalletPolicyRead,
  next: WalletPolicyRead,
  toOld: readonly number[],
  ruleClass: number
): boolean {
  const run = runOf(next.nodes, ruleClass);
  const was = runOf(old.nodes, ruleClass);
  if (!isPlain(run) || !isPlain(was)) {
    const named = (p: WalletPolicyRead, node: RuleNode) =>
      p.members[argBytes(node.arg)[0] ?? -1];
    const moved = run.some(
      (node) =>
        node.op === NODE.MEMBER &&
        !sameMember(named(next, node), named(old, node))
    );
    return sameNodes(run, was) && !moved;
  }
  for (let set = 0; set < 1 << toOld.length; set += 1) {
    if (evaluate(run, set) && !evaluate(was, oldSetOf(set, toOld))) {
      return false;
    }
  }
  return true;
}

/**
 * Whether new rules only strengthen the rules in force, so the chain
 * applies them at once: every new member was a member, matched by
 * address and kind (a helper made an ordinary member is new), the same
 * classes have rules, and every set of members that meets a new rule met
 * the old one; the daily limit not raised; the recovery's wait unchanged;
 * and the member who can stop a recovery alone none, or the same member.
 * Whether a helper signed, which makes any change wait, is the caller's.
 */
export function strengthens(
  old: WalletPolicyRead,
  next: WalletPolicyRead
): boolean {
  if (!sameFigures(old, next)) {
    return false;
  }
  const toOld = next.members.map((member) =>
    old.members.findIndex((o) => sameMember(member, o))
  );
  if (toOld.includes(-1) || toOld.length > WALLET_POLICY_LIMITS.MEMBERS) {
    return false;
  }
  return (
    sameClasses(old.nodes, next.nodes) &&
    classesOf(next.nodes).every((ruleClass) =>
      ruleStrengthens(old, next, toOld, ruleClass)
    )
  );
}
