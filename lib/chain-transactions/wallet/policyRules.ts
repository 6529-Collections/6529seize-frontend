/**
 * A wallet's rules as the 6529 chain judges who signed for it: each class's
 * rule is a run of nodes (chain-tx `shared.rs`), read in direct mode, where
 * the signers are the members that approve. The functions here mirror
 * `shared::evaluate` and `shared::minimal_set_ok`, and `WalletPolicy`'s
 * `set_of` and `stop_class` (`wallet_rules.rs`), over the members and nodes
 * that GET /v1/wallets/{wallet} serves, or that a body to sign carries.
 */

/** The rule classes (chain-tx `shared.rs` `class`). */
export const RULE_CLASS = {
  MONEY: 1,
  POLICY: 2,
  RECOVERY: 3,
  EVERYDAY: 4,
  STOP: 5,
} as const;

/**
 * A member's kind (chain-tx `shared.rs`): a wallet's key; another 6529
 * wallet; a helper, a key that counts only in the POLICY, RECOVERY and
 * STOP rules; a helper wallet.
 */
export const MEMBER_KIND = {
  WALLET: 1,
  ACCOUNT: 2,
  HELPER: 3,
  HELPER_ACCOUNT: 4,
} as const;

/** The node operations a rule in direct mode reads. */
const NODE = { MEMBER: 1, ALL: 2, ANY: 3, AT_LEAST: 4 } as const;

/** The chain counts at most 16 members; bit i of a set is member i. */
const MAX_MEMBERS = 16;

/** One node of a rule: as the read serves it, or as a body carries it. */
export interface RuleNode {
  readonly class: number;
  readonly op: number;
  /** Earlier nodes of the same class's run, by their place in it. */
  readonly inputs: readonly number[];
  /** Hex: a MEMBER's index, or how many inputs an AT_LEAST needs. */
  readonly arg: string;
}

/** A member of a wallet's rules, by its place in the list. */
export interface RuleMember {
  readonly index: number;
  readonly kind: number;
  /** The member's key address, lowercase; null when its id isn't one. */
  readonly address: string | null;
}

/** A class's rule: its nodes, in the order the policy lists them. */
export const runOf = (
  nodes: readonly RuleNode[],
  ruleClass: number
): readonly RuleNode[] => nodes.filter((node) => node.class === ruleClass);

/** A node argument's first byte, or null for an empty or unreadable one. */
function firstByte(arg: string): number | null {
  const text = /^0x([0-9a-fA-F]{2})/.exec(arg);
  return text?.[1] === undefined ? null : Number.parseInt(text[1], 16);
}

/**
 * A run's value for the members in `signed` (bit i for member i), as the
 * chain's `evaluate` with no proposal: the last node's value. An input
 * that isn't an earlier node reads false, and AFTER, DELAY and the weight
 * nodes read false, since nothing here waits or weighs.
 */
export function evaluate(run: readonly RuleNode[], signed: number): boolean {
  const values: boolean[] = [];
  let last = false;
  run.forEach((node, i) => {
    const input = (j: number): boolean => j < i && values[j] === true;
    let value = false;
    if (node.op === NODE.MEMBER) {
      const k = firstByte(node.arg);
      value = k !== null && k < MAX_MEMBERS && ((signed >> k) & 1) === 1;
    } else if (node.op === NODE.ALL) {
      value = node.inputs.every(input);
    } else if (node.op === NODE.ANY) {
      value = node.inputs.some(input);
    } else if (node.op === NODE.AT_LEAST) {
      value = node.inputs.filter(input).length >= (firstByte(node.arg) ?? 0);
    }
    values[i] = value;
    last = value;
  });
  return last;
}

/** Whether the members in `signed` meet a class's rule; false with none. */
export const meets = (
  nodes: readonly RuleNode[],
  ruleClass: number,
  signed: number
): boolean => {
  const run = runOf(nodes, ruleClass);
  return run.length > 0 && evaluate(run, signed);
};

/**
 * The minimal-set rule: the members in `signed` meet a class's rule, and
 * it fails without any one of them. False for a class with no rule.
 */
export function meetsMinimal(
  nodes: readonly RuleNode[],
  ruleClass: number,
  signed: number
): boolean {
  const run = runOf(nodes, ruleClass);
  if (run.length === 0 || !evaluate(run, signed)) {
    return false;
  }
  for (let x = 0; x < MAX_MEMBERS; x += 1) {
    if (((signed >> x) & 1) === 1 && evaluate(run, signed & ~(1 << x))) {
      return false;
    }
  }
  return true;
}

/** Whether a MEMBER node of a class's rule names member `index`. */
export const names = (
  nodes: readonly RuleNode[],
  ruleClass: number,
  index: number
): boolean =>
  runOf(nodes, ruleClass).some(
    (node) => node.op === NODE.MEMBER && firstByte(node.arg) === index
  );

/** The class that stops a waiting change: STOP when there is that rule, else POLICY. */
export const stopClass = (nodes: readonly RuleNode[]): number =>
  runOf(nodes, RULE_CLASS.STOP).length > 0
    ? RULE_CLASS.STOP
    : RULE_CLASS.POLICY;

/**
 * The rule that stops a waiting change (`stopClass`) as text to compare,
 * each MEMBER node read as its member's kind and address, as chain-tx
 * `holds::stop_bytes` reads it: the same rule over the same members gives
 * the same text, wherever they sit in the list.
 */
export function stopRuleText(
  members: readonly RuleMember[],
  nodes: readonly RuleNode[]
): string {
  return JSON.stringify(
    runOf(nodes, stopClass(nodes)).map((node) => {
      const k = node.op === NODE.MEMBER ? firstByte(node.arg) : null;
      const member = members.find((m) => m.index === k);
      return [
        node.op,
        node.inputs,
        member === undefined
          ? node.arg.toLowerCase()
          : [member.kind, member.address],
      ];
    })
  );
}

/** How many members a set holds. */
export function membersIn(signed: number): number {
  let count = 0;
  for (let x = 0; x < MAX_MEMBERS; x += 1) {
    count += (signed >> x) & 1;
  }
  return count;
}

/** The member a key address signs as, or null when it is none. */
export function memberOf(
  members: readonly RuleMember[],
  address: string
): RuleMember | null {
  const wanted = address.toLowerCase();
  return (
    members.find(
      (member) => member.index < MAX_MEMBERS && member.address === wanted
    ) ?? null
  );
}

/** The signers as a set of members, or why the chain would refuse them. */
type SignerSet =
  | { readonly ok: true; readonly set: number; readonly helpers: boolean }
  | {
      readonly ok: false;
      /**
       * KEY_NOT_BOUND: a signer is no member, or a helper where helpers
       * can't sign; SIGNATURE_LIST: one member signs twice.
       */
      readonly problem: "KEY_NOT_BOUND" | "SIGNATURE_LIST";
      /** The signer it names. */
      readonly signer: string;
    };

/**
 * The members that sign, as the chain's `signer_set` reads them: each a
 * member, a helper only where `helpersSign`, and none twice.
 */
export function signerSet(
  members: readonly RuleMember[],
  signers: readonly string[],
  helpersSign: boolean
): SignerSet {
  let set = 0;
  let helpers = false;
  for (const signer of signers) {
    const member = memberOf(members, signer);
    const helper = member?.kind === MEMBER_KIND.HELPER;
    if (member === null || (helper && !helpersSign)) {
      return { ok: false, problem: "KEY_NOT_BOUND", signer };
    }
    if (((set >> member.index) & 1) === 1) {
      return { ok: false, problem: "SIGNATURE_LIST", signer };
    }
    set |= 1 << member.index;
    helpers = helpers || helper;
  }
  return { ok: true, set, helpers };
}
