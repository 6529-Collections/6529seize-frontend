import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import type {
  PolicyCancelBody,
  PolicySet2Body,
} from "@/lib/chain/codec/walletOps";
import { CANCEL_KIND, SAFETY_LANES } from "@/lib/chain/codec/walletOps";
import { msText } from "@/lib/chain-transactions/records/format";
import type { Say } from "@/lib/chain-transactions/send";

import { signerName } from "./members";
import {
  policyReadOf,
  strengthens,
  walletPolicyFault,
  walletPolicyFaultKey,
} from "./policyCheck";
import type { WalletPolicyFault } from "./policyCheck";
import {
  meets,
  meetsMinimal,
  RULE_CLASS,
  runOf,
  signerSet,
  stopClass,
  stopRuleText,
} from "./policyRules";
import { refusalWords } from "./refusals";
import type { WalletPolicyRead, WalletRulesRead } from "./walletRules";

/**
 * A change to a wallet's own rules (POLICY_SET at opVersion 2), a stop of
 * a waiting change (POLICY_CANCEL), and a permission taken back by a
 * wallet with rules (CAPABILITY_REVOKE), as the 6529 chain judges who
 * signs them (chain-tx `wallet_rules.rs`, `judge`, `lane_rule`) and what
 * their handlers do (chain-exec `wallet.rs`, `policy_set` and
 * `policy_cancel`), over the wallet's rules as the page read them. Each
 * is signed with principal zero; helpers sign the first two, not a revoke.
 */

/** How often the member named for it can stop a recovery alone. */
export const SOLO_STOP_EVERY_MS = 30 * 86_400_000;

/** The nonce lane a stop by that member alone takes: lanes 8 to 15 refuse it. */
export const SOLO_STOP_LANE = 2;

/** The rules in force at `nowMs`: a change due by then has applied. */
export function policyAt(rules: WalletRulesRead, nowMs: number) {
  const { pending } = rules;
  return pending !== null && pending.appliesAtMs <= nowMs
    ? pending.policy
    : rules.policy;
}

/** The kind of change still waiting at `nowMs`, if any. */
export function waitingAt(
  rules: WalletRulesRead,
  nowMs: number
): "recovery" | "weakening" | null {
  const { pending } = rules;
  return pending !== null && pending.appliesAtMs > nowMs ? pending.kind : null;
}

/** On nonce lanes 8 to 15 the signers meet POLICY, RECOVERY or the stop rule. */
function laneAllows(
  policy: WalletPolicyRead,
  set: number,
  nonceLane: number
): boolean {
  return (
    !SAFETY_LANES.includes(nonceLane) ||
    [RULE_CLASS.POLICY, RULE_CLASS.RECOVERY, stopClass(policy.nodes)].some(
      (ruleClass) => meets(policy.nodes, ruleClass, set)
    )
  );
}

/** Whether the member named for it can stop a recovery alone at `nowMs`. */
const soloStopFree = (rules: WalletRulesRead, nowMs: number) =>
  rules.lastSoloStopMs === 0 ||
  nowMs - rules.lastSoloStopMs >= SOLO_STOP_EVERY_MS;

/** A refusal in the record's words for `op`, as a line that refuses. */
const refused = (op: string, name: string): Say => ({
  tone: "bad",
  key: refusalWords(op, name),
});

const SIGNED_TWICE: MessageKey = "transactions.do.member.signedTwice";

// ------------------------------------------------------------ POLICY_SET

interface PolicySetInput {
  readonly body: PolicySet2Body;
  /** The wallet's rules; null for a wallet with none yet. */
  readonly rules: WalletRulesRead | null;
  /** The key addresses that sign, entry 0's first. */
  readonly signers: readonly string[];
  readonly nowMs: number;
  /**
   * The rule version at the head (GET /v1/ops); null when it didn't read,
   * which is judged as rule version 17 or later, so a change that may
   * wait is never said to apply at once.
   */
  readonly ruleVersion: number | null;
}

/** The rule version from which a change of who can cancel can wait. */
const STOP_WAITS_FROM = 17;

/**
 * Whether a change waits even though it only strengthens the rules: from
 * rule version 17, for a wallet with an EVERYDAY rule, a change of who
 * meets the rule that stops a waiting change, so whoever meets MONEY
 * can't take away at once the members who can cancel what they started
 * (chain-exec `wallet.rs` `policy_set`, chain-tx `holds::stop_changes`).
 */
function stopWaits(
  now: WalletPolicyRead,
  next: WalletPolicyRead,
  ruleVersion: number | null
): boolean {
  const before17 =
    typeof ruleVersion === "number" && ruleVersion < STOP_WAITS_FROM;
  return (
    !before17 &&
    runOf(now.nodes, RULE_CLASS.EVERYDAY).length > 0 &&
    stopRuleText(now.members, now.nodes) !==
      stopRuleText(next.members, next.nodes)
  );
}

/**
 * Why the chain would refuse this change of rules, or null:
 * - a `WalletPolicyFault`: the new rules aren't ones it takes;
 * - FIRST_ALONE: a wallet with no rules sets its first ones alone;
 * - KEY_NOT_BOUND, SIGNATURE_LIST: a signer is no member, or one signs
 *   twice;
 * - SIGNER_THRESHOLD: the signers aren't a minimal set of the POLICY rule;
 * - RECOVERY_PENDING: a recovery waits, and this change would wait too.
 * Whether an identity's rules name the wallet, and whether each new member
 * has signed on the chain before, are read at review (entries/wallet.ts).
 */
type PolicySetProblem =
  | WalletPolicyFault
  | "FIRST_ALONE"
  | "KEY_NOT_BOUND"
  | "SIGNATURE_LIST"
  | "SIGNER_THRESHOLD"
  | "RECOVERY_PENDING";

export function policySetProblem(
  input: PolicySetInput
): PolicySetProblem | null {
  const { body, rules, signers, nowMs, ruleVersion } = input;
  const fault = walletPolicyFault(body);
  if (fault !== null) {
    return fault;
  }
  if (rules === null) {
    return signers.length > 1 ? "FIRST_ALONE" : null;
  }
  const policy = policyAt(rules, nowMs);
  const signed = signerSet(policy.members, signers, true);
  if (!signed.ok) {
    return signed.problem;
  }
  if (!meetsMinimal(policy.nodes, RULE_CLASS.POLICY, signed.set)) {
    return "SIGNER_THRESHOLD";
  }
  const next = policyReadOf(body);
  const atOnce =
    !signed.helpers &&
    strengthens(policy, next) &&
    !stopWaits(policy, next, ruleVersion);
  return waitingAt(rules, nowMs) === "recovery" && !atOnce
    ? "RECOVERY_PENDING"
    : null;
}

export function policySetGuard(input: PolicySetInput): Say | null {
  const problem = policySetProblem(input);
  if (problem === null) {
    return null;
  }
  if (problem === "FIRST_ALONE") {
    return { tone: "bad", key: "transactions.do.rules.firstAlone" };
  }
  if (problem === "SIGNATURE_LIST") {
    return { tone: "bad", key: SIGNED_TWICE };
  }
  if (
    problem === "KEY_NOT_BOUND" ||
    problem === "SIGNER_THRESHOLD" ||
    problem === "RECOVERY_PENDING"
  ) {
    return refused("POLICY_SET", problem);
  }
  return { tone: "bad", key: walletPolicyFaultKey(problem) };
}

/** When a change the chain takes applies. */
type PolicySetTiming =
  | {
      readonly atOnce: true;
      /** The wallet's first rules. */
      readonly first: boolean;
      /** A looser change was waiting, and this one ends it. */
      readonly dropsWaiting: boolean;
    }
  | {
      readonly atOnce: false;
      readonly appliesAtMs: number;
      /** It waits because a helper signs, though it only strengthens. */
      readonly byHelper: boolean;
      /**
       * It waits because it changes who can cancel a change, though it
       * only strengthens and no helper signs (`stopWaits`).
       */
      readonly byStop: boolean;
      /** A looser change was waiting, and this one takes its place. */
      readonly replacesWaiting: boolean;
    };

/**
 * When the change applies: a wallet's first rules, and a change that only
 * strengthens the rules, that no helper signs and that doesn't wait for a
 * change of who can cancel (`stopWaits`), at once; any other waits
 * `policyDelayMs` (GET /v1/ops), taking the place of a looser change that
 * waits. A waiting recovery stays.
 */
export function policySetTiming(
  input: PolicySetInput & { readonly policyDelayMs: number }
): PolicySetTiming {
  const { body, rules, signers, nowMs, policyDelayMs, ruleVersion } = input;
  if (rules === null) {
    return { atOnce: true, first: true, dropsWaiting: false };
  }
  const policy = policyAt(rules, nowMs);
  const next = policyReadOf(body);
  const signed = signerSet(policy.members, signers, true);
  const helpers = signed.ok && signed.helpers;
  const strong = strengthens(policy, next);
  const byStop = strong && !helpers && stopWaits(policy, next, ruleVersion);
  const looser = waitingAt(rules, nowMs) === "weakening";
  return strong && !helpers && !byStop
    ? { atOnce: true, first: false, dropsWaiting: looser }
    : {
        atOnce: false,
        appliesAtMs: nowMs + policyDelayMs,
        byHelper: strong && helpers,
        byStop,
        replacesWaiting: looser,
      };
}

/** Why a change waits, in the line that says until when. */
export const waitsKey = (timing: {
  readonly byHelper: boolean;
  readonly byStop: boolean;
}): MessageKey => {
  if (timing.byHelper) {
    return "transactions.do.rules.waits.helper";
  }
  return timing.byStop
    ? "transactions.do.rules.waits.stop"
    : "transactions.do.rules.waits";
};

/** The change's timing in lines for the confirm. */
export function policySetFacts(
  locale: SupportedLocale,
  timing: PolicySetTiming
): readonly Say[] {
  if (timing.atOnce) {
    const lines: Say[] = [
      {
        tone: "ok",
        key: timing.first
          ? "transactions.do.rules.first"
          : "transactions.do.rules.atOnce",
      },
    ];
    if (timing.dropsWaiting) {
      lines.push({ tone: "dim", key: "transactions.do.rules.drops" });
    }
    return lines;
  }
  const lines: Say[] = [
    {
      tone: "warn",
      key: waitsKey(timing),
      values: { time: msText(locale, BigInt(timing.appliesAtMs)) },
    },
  ];
  if (timing.replacesWaiting) {
    lines.push({ tone: "dim", key: "transactions.do.rules.replaces" });
  }
  return lines;
}

/**
 * `policyDelayMs` from the answer of GET /v1/ops: how long a looser
 * change waits; null when it doesn't read.
 */
export function policyDelayMsOf(data: unknown): number | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const value = (data as Readonly<Record<string, unknown>>)["policyDelayMs"];
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    return null;
  }
  const ms = Number(value);
  return Number.isSafeInteger(ms) ? ms : null;
}

/** `ruleVersion` from the answer of GET /v1/ops; null when it doesn't read. */
export function ruleVersionOf(data: unknown): number | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const value = (data as Readonly<Record<string, unknown>>)["ruleVersion"];
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

// ------------------------------------------------------------ POLICY_CANCEL

/**
 * The stop of whatever waits at `nowMs`, ready to sign: a looser change
 * (kind 1) or a recovery (kind 2); null when nothing waits.
 */
export function policyCancelPrefill(
  rules: WalletRulesRead | null,
  nowMs: number
): PolicyCancelBody | null {
  const waiting = rules === null ? null : waitingAt(rules, nowMs);
  if (waiting === null) {
    return null;
  }
  return {
    kind: waiting === "recovery" ? CANCEL_KIND.RECOVERY : CANCEL_KIND.WEAKENING,
    proposalId: ZERO32,
  };
}

/**
 * Whether these signers would stop a waiting recovery by the solo stop:
 * the one member the rules name for it, alone, where they don't meet the
 * stop rule. Such a stop goes on nonce lane 2.
 */
export function isSoloStop(
  rules: WalletRulesRead,
  signers: readonly string[],
  nowMs: number
): boolean {
  const policy = policyAt(rules, nowMs);
  const signed = signerSet(policy.members, signers, true);
  return (
    signed.ok &&
    !meetsMinimal(policy.nodes, stopClass(policy.nodes), signed.set) &&
    waitingAt(rules, nowMs) === "recovery" &&
    policy.soloStop !== null &&
    policy.soloStop < 16 &&
    signed.set === 1 << policy.soloStop
  );
}

interface PolicyCancelInput {
  readonly body: Pick<PolicyCancelBody, "kind">;
  readonly rules: WalletRulesRead | null;
  readonly signers: readonly string[];
  /** The transaction's nonce lane. */
  readonly nonceLane: number;
  readonly nowMs: number;
}

/**
 * Why the chain would refuse this stop, or null:
 * - KIND: a kind a wallet's own cancel never takes: a change of control
 *   (4), or no kind at all. A wallet cancels a looser change (1) or a
 *   recovery (2); it has no proposals (3), so one finds nothing
 *   (NOT_FOUND);
 * - KEY_NOT_BOUND, SIGNATURE_LIST: a signer is no member, or one signs
 *   twice;
 * - SIGNER_THRESHOLD: the signers aren't a minimal set of the stop rule
 *   (STOP, or POLICY without one), nor the solo stop; on nonce lanes 8 to
 *   15 they don't meet POLICY, RECOVERY or the stop rule;
 * - SOLO_WAIT: the solo stop, less than 30 days after the last;
 * - NOT_FOUND: nothing of that kind waits.
 */
type PolicyCancelProblem =
  | "KIND"
  | "KEY_NOT_BOUND"
  | "SIGNATURE_LIST"
  | "SIGNER_THRESHOLD"
  | "SOLO_WAIT"
  | "NOT_FOUND";

export function policyCancelProblem(
  input: PolicyCancelInput
): PolicyCancelProblem | null {
  const { body, rules, signers, nonceLane, nowMs } = input;
  const kinds: readonly number[] = [
    CANCEL_KIND.WEAKENING,
    CANCEL_KIND.RECOVERY,
    CANCEL_KIND.PROPOSAL,
  ];
  if (!kinds.includes(body.kind)) {
    return "KIND";
  }
  if (rules === null) {
    return signers.length > 1 ? "SIGNATURE_LIST" : "NOT_FOUND";
  }
  const policy = policyAt(rules, nowMs);
  const signed = signerSet(policy.members, signers, true);
  if (!signed.ok) {
    return signed.problem;
  }
  if (!laneAllows(policy, signed.set, nonceLane)) {
    return "SIGNER_THRESHOLD";
  }
  const waiting = waitingAt(rules, nowMs);
  if (!meetsMinimal(policy.nodes, stopClass(policy.nodes), signed.set)) {
    const solo =
      body.kind === CANCEL_KIND.RECOVERY && isSoloStop(rules, signers, nowMs);
    if (!solo) {
      return "SIGNER_THRESHOLD";
    }
    if (!soloStopFree(rules, nowMs)) {
      return "SOLO_WAIT";
    }
  }
  if (body.kind === CANCEL_KIND.PROPOSAL) {
    return "NOT_FOUND";
  }
  const wanted = body.kind === CANCEL_KIND.RECOVERY ? "recovery" : "weakening";
  return waiting === wanted ? null : "NOT_FOUND";
}

/** The member the rules name to stop a recovery alone, named; null for none. */
function soloStopName(
  locale: SupportedLocale,
  policy: WalletPolicyRead
): string | null {
  const solo =
    policy.soloStop === null ? undefined : policy.members[policy.soloStop];
  const address = solo?.address ?? null;
  return address === null ? null : signerName(locale, policy.members, address);
}

export function policyCancelGuard(
  locale: SupportedLocale,
  input: PolicyCancelInput
): Say | null {
  const problem = policyCancelProblem(input);
  const { rules, nowMs } = input;
  if (problem === "SOLO_WAIT" && rules !== null) {
    return {
      tone: "bad",
      key: "transactions.do.stop.soloWait",
      values: {
        member: soloStopName(locale, policyAt(rules, nowMs)) ?? "",
        time: msText(locale, BigInt(rules.lastSoloStopMs + SOLO_STOP_EVERY_MS)),
      },
    };
  }
  if (problem === null) {
    return null;
  }
  if (problem === "KIND") {
    return { tone: "bad", key: "transactions.do.stop.kind" };
  }
  if (problem === "SIGNATURE_LIST") {
    return { tone: "bad", key: SIGNED_TWICE };
  }
  return refused("POLICY_CANCEL", problem);
}

/**
 * What waits, in lines for the cancel screen: the change or recovery and
 * when it applies, and whether the member named for it can stop a
 * recovery alone, now or from when.
 */
export function policyCancelFacts(
  locale: SupportedLocale,
  rules: WalletRulesRead | null,
  nowMs: number
): readonly Say[] {
  const waiting = rules === null ? null : waitingAt(rules, nowMs);
  if (rules === null || waiting === null || rules.pending === null) {
    return [{ tone: "dim", key: "transactions.do.stop.none" }];
  }
  const time = (ms: number) => msText(locale, BigInt(ms));
  const lines: Say[] = [
    {
      tone: "warn",
      key:
        waiting === "recovery"
          ? "transactions.do.stop.recovery"
          : "transactions.do.stop.weakening",
      values: { time: time(rules.pending.appliesAtMs) },
    },
  ];
  const member = soloStopName(locale, policyAt(rules, nowMs));
  if (waiting === "recovery" && member !== null) {
    lines.push(
      soloStopFree(rules, nowMs)
        ? {
            tone: "dim",
            key: "transactions.do.stop.solo",
            values: { member },
          }
        : {
            tone: "dim",
            key: "transactions.do.stop.soloAgain",
            values: {
              member,
              time: time(rules.lastSoloStopMs + SOLO_STOP_EVERY_MS),
            },
          }
    );
  }
  return lines;
}

// ------------------------------------------------------------ CAPABILITY_REVOKE

/**
 * A permission taken back by a wallet with rules of its own, as its rules
 * judge the signers: any one member that is not a helper, or a minimal
 * set of the MONEY rule; on nonce lanes 8 to 15, signers that meet
 * POLICY, RECOVERY or the stop rule. Null when they can sign it; a wallet
 * with no rules signs alone with its own key.
 */
export function walletRevokeProblem(input: {
  readonly rules: WalletRulesRead | null;
  readonly signers: readonly string[];
  readonly nonceLane: number;
  readonly nowMs: number;
}): "KEY_NOT_BOUND" | "SIGNATURE_LIST" | "SIGNER_THRESHOLD" | null {
  const { rules, signers, nonceLane, nowMs } = input;
  if (rules === null) {
    return signers.length > 1 ? "SIGNATURE_LIST" : null;
  }
  const policy = policyAt(rules, nowMs);
  const signed = signerSet(policy.members, signers, false);
  if (!signed.ok) {
    return signed.problem;
  }
  if (!laneAllows(policy, signed.set, nonceLane)) {
    return "SIGNER_THRESHOLD";
  }
  const alone = signers.length === 1;
  return alone || meetsMinimal(policy.nodes, RULE_CLASS.MONEY, signed.set)
    ? null
    : "SIGNER_THRESHOLD";
}

export function walletRevokeGuard(
  input: Parameters<typeof walletRevokeProblem>[0]
): Say | null {
  const problem = walletRevokeProblem(input);
  if (problem === "SIGNATURE_LIST") {
    return { tone: "bad", key: SIGNED_TWICE };
  }
  return problem === null ? null : refused("CAPABILITY_REVOKE", problem);
}
