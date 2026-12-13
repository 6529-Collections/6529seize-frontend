import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { RecoveryStart2Body } from "@/lib/chain/codec/walletOps";
import { refusalKey } from "@/lib/chain-transactions/records";
import { msText } from "@/lib/chain-transactions/records/format";
import type { Say } from "@/lib/chain-transactions/send";

import { memberName } from "./members";
import { walletPolicyFault, walletPolicyFaultKey } from "./policyCheck";
import type { WalletPolicyFault } from "./policyCheck";
import { policyAt, waitingAt } from "./policyChange";
import {
  MEMBER_KIND,
  meets,
  names,
  RULE_CLASS,
  runOf,
  signerSet,
  stopClass,
} from "./policyRules";
import type { RuleMember } from "./policyRules";
import type { WalletPolicyRead, WalletRulesRead } from "./walletRules";

/**
 * A recovery of a wallet with rules of its own (RECOVERY_START at
 * opVersion 2): new rules, started by members its RECOVERY rule names,
 * that wait before they apply. As the 6529 chain judges it (chain-tx
 * `wallet_rules.rs`: `check_op`, `judge`, `starters_ok`, `delay_kind`
 * and `delay_ms`) and its handler applies it (chain-exec `wallet.rs`,
 * `recovery_start`), over the wallet's rules as the page read them.
 *
 * The body's `starters` names who starts it, bit i for member i of the
 * rules in force, and they are exactly the members who sign. It goes on
 * a safety nonce lane (8 to 15), where the signers have to meet the
 * RECOVERY rule, which they do here anyway. Whether each new member has
 * signed on the chain before is the chain's to say.
 */

const DAY_MS = 86_400_000;
const MAX_MEMBERS = 16;

/**
 * How long a recovery waits, by who starts it:
 * - `fast`: the chain's `policyDelayMs` (GET /v1/ops), when the starters
 *   still meet the RECOVERY rule without any one of them, and one of them
 *   isn't a recovery contact;
 * - `helpers`: twice the rules' `recoveryDelayDays`, when every starter
 *   is a recovery contact;
 * - `normal`: the rules' `recoveryDelayDays`.
 */
export type RecoveryDelay = "fast" | "helpers" | "normal";

/** The members in a set, by index, ascending. */
const indexesOf = (set: number): number[] =>
  Array.from({ length: MAX_MEMBERS }, (_, i) => i).filter(
    (i) => ((set >> i) & 1) === 1
  );

const without = (set: number, index: number): number => set & ~(1 << index);

/** The members of a kind, or of any other kind, as a set. */
function setOf(policy: WalletPolicyRead, helpers: boolean): number {
  return policy.members.reduce(
    (set, member) =>
      member.index < MAX_MEMBERS &&
      (member.kind === MEMBER_KIND.HELPER) === helpers
        ? set | (1 << member.index)
        : set,
    0
  );
}

const recoveryMet = (policy: WalletPolicyRead, set: number): boolean =>
  meets(policy.nodes, RULE_CLASS.RECOVERY, set);

/** How long `starters` would wait; the set has to meet the RECOVERY rule. */
export function recoveryDelayOf(
  policy: WalletPolicyRead,
  starters: number
): RecoveryDelay {
  const each = indexesOf(starters);
  const fast =
    each.length >= 2 &&
    (starters & setOf(policy, false)) !== 0 &&
    each.every((i) => recoveryMet(policy, without(starters, i)));
  if (fast) {
    return "fast";
  }
  return (starters & ~setOf(policy, true)) === 0 ? "helpers" : "normal";
}

/** The wait in ms, by the rules in force when the recovery starts. */
export function recoveryDelayMs(
  policy: WalletPolicyRead,
  delay: RecoveryDelay,
  policyDelayMs: number
): number {
  const days = policy.recoveryDelayDays * DAY_MS;
  if (delay === "fast") {
    return policyDelayMs;
  }
  return delay === "helpers" ? 2 * days : days;
}

/** The members the RECOVERY rule names: the ones who can start a recovery. */
export const recoveryMembers = (
  policy: WalletPolicyRead
): readonly RuleMember[] =>
  policy.members.filter((member) =>
    names(policy.nodes, RULE_CLASS.RECOVERY, member.index)
  );

/**
 * The chain's starters rule, which takes the place of the minimal-set
 * rule here: each starter is named in the RECOVERY rule (NOT_NAMED), they
 * meet it (NOT_MET), and each is needed (NOT_NEEDED). A starter is needed
 * when the rule isn't met without it, or when the others alone would lose
 * the fast wait. One that only turns a recovery contacts' wait into the
 * rules' own wait isn't needed. `index` names the member at fault.
 */
export type StartersCheck =
  | { readonly ok: true; readonly delay: RecoveryDelay }
  | {
      readonly ok: false;
      readonly fault: "NOT_NAMED" | "NOT_MET" | "NOT_NEEDED";
      readonly index: number | null;
    };

export function startersCheck(
  policy: WalletPolicyRead,
  starters: number
): StartersCheck {
  const each = indexesOf(starters);
  const unnamed = each.find(
    (i) => !names(policy.nodes, RULE_CLASS.RECOVERY, i)
  );
  if (unnamed !== undefined) {
    return { ok: false, fault: "NOT_NAMED", index: unnamed };
  }
  if (!recoveryMet(policy, starters)) {
    return { ok: false, fault: "NOT_MET", index: null };
  }
  const delay = recoveryDelayOf(policy, starters);
  const spare = each.find((i) => {
    const less = without(starters, i);
    return (
      recoveryMet(policy, less) &&
      !(delay === "fast" && recoveryDelayOf(policy, less) !== "fast")
    );
  });
  return spare === undefined
    ? { ok: true, delay }
    : { ok: false, fault: "NOT_NEEDED", index: spare };
}

/**
 * The body's `starters` for these signers: the members they sign as, bit
 * i for member i of the rules in force. Null when the wallet has no rules
 * or a signer is no member, or one signs twice.
 */
export function startersOf(
  rules: WalletRulesRead | null,
  signers: readonly string[],
  nowMs: number
): number | null {
  if (rules === null) {
    return null;
  }
  const signed = signerSet(policyAt(rules, nowMs).members, signers, true);
  return signed.ok ? signed.set : null;
}

export interface RecoveryStartInput {
  readonly body: RecoveryStart2Body;
  /** The wallet's rules; null for a wallet with none. */
  readonly rules: WalletRulesRead | null;
  /** The key addresses that sign, entry 0's first. */
  readonly signers: readonly string[];
  readonly nowMs: number;
}

/**
 * Why the chain would refuse this recovery, or null, in the chain's order:
 * - a `WalletPolicyFault`: the new rules aren't ones it takes;
 * - STARTERS: `starters` names no one, or not exactly the members who
 *   sign;
 * - NO_RULE: the wallet has no rules, or no RECOVERY rule;
 * - KEY_NOT_BOUND, SIGNATURE_LIST: a signer is no member, or one signs
 *   twice;
 * - NOT_NAMED, NOT_MET, NOT_NEEDED: the starters rule (`StartersCheck`);
 * - STOP_NEEDED: a change or a recovery waits, and the starters don't
 *   meet the rule that cancels it, as a recovery that takes its place
 *   has to.
 * All but the first two and the signer list are the chain's 0x0212.
 */
export type RecoveryStartProblem =
  | WalletPolicyFault
  | "STARTERS"
  | "NO_RULE"
  | "KEY_NOT_BOUND"
  | "SIGNATURE_LIST"
  | "NOT_NAMED"
  | "NOT_MET"
  | "NOT_NEEDED"
  | "STOP_NEEDED";

interface Found {
  readonly problem: RecoveryStartProblem;
  /** The member it names, by index in the rules in force. */
  readonly member: RuleMember | null;
}

function recoveryStartFound(input: RecoveryStartInput): Found | null {
  const { body, rules, signers, nowMs } = input;
  const fault = walletPolicyFault(body);
  if (fault !== null) {
    return { problem: fault, member: null };
  }
  if (body.starters === 0) {
    return { problem: "STARTERS", member: null };
  }
  if (rules === null) {
    return { problem: "NO_RULE", member: null };
  }
  const policy = policyAt(rules, nowMs);
  const signed = signerSet(policy.members, signers, true);
  if (!signed.ok) {
    return { problem: signed.problem, member: null };
  }
  if (body.starters !== signed.set) {
    return { problem: "STARTERS", member: null };
  }
  if (runOf(policy.nodes, RULE_CLASS.RECOVERY).length === 0) {
    return { problem: "NO_RULE", member: null };
  }
  const check = startersCheck(policy, signed.set);
  if (!check.ok) {
    const member = policy.members.find((m) => m.index === check.index) ?? null;
    return { problem: check.fault, member };
  }
  const stops = meets(policy.nodes, stopClass(policy.nodes), signed.set);
  return waitingAt(rules, nowMs) !== null && !stops
    ? { problem: "STOP_NEEDED", member: null }
    : null;
}

export function recoveryStartProblem(
  input: RecoveryStartInput
): RecoveryStartProblem | null {
  return recoveryStartFound(input)?.problem ?? null;
}

const DO_KEYS: Readonly<Partial<Record<RecoveryStartProblem, MessageKey>>> = {
  STARTERS: "transactions.do.recovery.starters",
  NO_RULE: "transactions.do.recovery.noRule",
  SIGNATURE_LIST: "transactions.do.member.signedTwice",
  NOT_NAMED: "transactions.do.recovery.notNamed",
  NOT_MET: "transactions.do.recovery.notMet",
  NOT_NEEDED: "transactions.do.recovery.notNeeded",
  STOP_NEEDED: "transactions.do.recovery.stopNeeded",
};

/**
 * The do screen's words for a recovery the chain would refuse, and the
 * member they name, if any; null when the chain would take it.
 */
export function recoveryStartRefusal(
  input: RecoveryStartInput
): { readonly key: MessageKey; readonly member: RuleMember | null } | null {
  const found = recoveryStartFound(input);
  if (found === null) {
    return null;
  }
  const { problem, member } = found;
  if (problem === "KEY_NOT_BOUND") {
    const key = refusalKey("RECOVERY_START", { name: problem });
    return key === null ? null : { key, member: null };
  }
  return {
    key: DO_KEYS[problem] ?? walletPolicyFaultKey(problem as WalletPolicyFault),
    member,
  };
}

export function recoveryStartGuard(
  locale: SupportedLocale,
  input: RecoveryStartInput
): Say | null {
  const refusal = recoveryStartRefusal(input);
  if (refusal === null) {
    return null;
  }
  const { key, member } = refusal;
  return member === null
    ? { tone: "bad", key }
    : { tone: "bad", key, values: { member: memberName(locale, member) } };
}

/** When a recovery these signers start applies, and what it replaces. */
export interface RecoveryStartTiming {
  readonly delay: RecoveryDelay;
  readonly appliesAtMs: number;
  /** The kind of change it takes the place of, if one waits. */
  readonly replaces: "recovery" | "weakening" | null;
}

/** Null until the signers meet the starters rule. */
export function recoveryStartTiming(input: {
  readonly rules: WalletRulesRead | null;
  readonly signers: readonly string[];
  readonly nowMs: number;
  readonly policyDelayMs: number;
}): RecoveryStartTiming | null {
  const { rules, signers, nowMs, policyDelayMs } = input;
  const starters = startersOf(rules, signers, nowMs);
  if (rules === null || starters === null) {
    return null;
  }
  const policy = policyAt(rules, nowMs);
  const check = startersCheck(policy, starters);
  if (!check.ok) {
    return null;
  }
  return {
    delay: check.delay,
    appliesAtMs: nowMs + recoveryDelayMs(policy, check.delay, policyDelayMs),
    replaces: waitingAt(rules, nowMs),
  };
}

const DELAY_KEYS: Readonly<Record<RecoveryDelay, MessageKey>> = {
  fast: "transactions.do.recovery.fast",
  helpers: "transactions.do.recovery.helpers",
  normal: "transactions.do.recovery.normal",
};

/** The recovery's wait, and what it replaces, in lines for the screen. */
export function recoveryStartFacts(
  locale: SupportedLocale,
  timing: RecoveryStartTiming
): readonly Say[] {
  const lines: Say[] = [
    {
      tone: "warn",
      key: DELAY_KEYS[timing.delay],
      values: { time: msText(locale, BigInt(timing.appliesAtMs)) },
    },
  ];
  if (timing.replaces !== null) {
    lines.push({
      tone: "dim",
      key:
        timing.replaces === "recovery"
          ? "transactions.do.recovery.replaces.recovery"
          : "transactions.do.recovery.replaces.weakening",
    });
  }
  return lines;
}
