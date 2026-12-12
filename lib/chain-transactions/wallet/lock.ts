import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { LOCK_ACTION } from "@/lib/chain/codec/walletOps";
import { msText } from "@/lib/chain-transactions/records/format";
import type { Say } from "@/lib/chain-transactions/send";

import { signerName } from "./members";
import { meetsMinimal, membersIn, RULE_CLASS, signerSet } from "./policyRules";
import type { RuleMember } from "./policyRules";
import type {
  WalletCooldown,
  WalletLock,
  WalletRulesRead,
} from "./walletRules";

/**
 * WALLET_LOCK as the 6529 chain judges it (chain-tx `wallet_rules.rs`,
 * `judge` and `LockRecord::apply`), over a wallet's rules as the page read
 * them. Any one member locks the wallet at once, and the lock lapses after
 * 7 days unless the members who sign its payments (its MONEY rule) confirm
 * it; a member whose lock ended waits 7 days before it locks alone again;
 * unlocking takes the MONEY rule. A recovery waiting holds an unconfirmed
 * lock past its lapse, and one that comes into force ends the lock.
 */

/** A locker whose lock ended waits this long (`LOCK_COOLDOWN_MS`). */
export const LOCK_COOLDOWN_MS = 7 * 86_400_000;

/** The lock and who waits, as they stand at a time after the read. */
export interface LockState {
  /** The lock in force; null when nothing is locked. */
  readonly lock: WalletLock | null;
  /** The members still waiting, each once, at its latest time. */
  readonly cooldown: readonly WalletCooldown[];
}

function waitUntil(
  list: readonly WalletCooldown[],
  member: string,
  untilMs: number
): readonly WalletCooldown[] {
  const latest = list
    .filter((entry) => entry.member === member)
    .reduce((until, entry) => Math.max(until, entry.untilMs), untilMs);
  return [
    ...list.filter((entry) => entry.member !== member),
    { member, untilMs: latest },
  ];
}

/**
 * The lock at `nowMs`, from a read at or before it: a recovery due by then
 * has ended any lock, with no one waiting; an unconfirmed lock past its
 * lapse, with no recovery waiting to hold it, has ended, and its locker
 * waits 7 days from the lapse; a wait whose time has come is over.
 */
export function lockAt(read: WalletRulesRead, nowMs: number): LockState {
  const pending = read.pending?.kind === "recovery" ? read.pending : null;
  const recoveryWaits = pending !== null && pending.appliesAtMs > nowMs;
  let lock = read.lock;
  let cooldown = read.cooldown;
  if (lock !== null && pending !== null && !recoveryWaits) {
    lock = null;
  } else if (
    lock !== null &&
    lock.lapseAtMs !== null &&
    nowMs >= lock.lapseAtMs &&
    !recoveryWaits
  ) {
    cooldown = waitUntil(
      cooldown,
      lock.locker,
      lock.lapseAtMs + LOCK_COOLDOWN_MS
    );
    lock = null;
  }
  return {
    lock,
    cooldown: cooldown.filter((entry) => entry.untilMs > nowMs),
  };
}

/** When `member` may lock alone again; null when it needn't wait. */
export function lockWaitUntil(state: LockState, member: string): number | null {
  const wanted = member.toLowerCase();
  const entry = state.cooldown.find((c) => c.member === wanted);
  return entry === undefined ? null : entry.untilMs;
}

/**
 * Why the chain would refuse this WALLET_LOCK, by its result's name, or
 * null when it would take it:
 * - SIGNER_THRESHOLD: the wallet has no rules, or its signers don't meet
 *   them: a lock by exactly one member or by the MONEY rule's minimal set,
 *   an unlock by that set alone;
 * - KEY_NOT_BOUND: a signer isn't a member;
 * - SIGNATURE_LIST: a member signs twice;
 * - LOCK_REFUSED: the lock wouldn't change: a lock over a confirmed one, a
 *   second lock by its own locker, a lock by a member still waiting, or an
 *   unlock with nothing locked.
 * `signers` are the key addresses that sign, the first being the one the
 * lock names; `rules` null is a wallet with no rules of its own.
 */
export function walletLockProblem(input: {
  readonly action: number;
  readonly rules: WalletRulesRead | null;
  readonly signers: readonly string[];
  readonly nowMs: number;
}): string | null {
  const { action, rules, signers, nowMs } = input;
  if (rules === null) {
    return "SIGNER_THRESHOLD";
  }
  const signed = signerSet(rules.policy.members, signers, true);
  if (!signed.ok) {
    return signed.problem;
  }
  const money = meetsMinimal(rules.policy.nodes, RULE_CLASS.MONEY, signed.set);
  const alone = membersIn(signed.set) === 1;
  if (action === LOCK_ACTION.UNLOCK ? !money : !(alone || money)) {
    return "SIGNER_THRESHOLD";
  }
  const state = lockAt(rules, nowMs);
  if (action === LOCK_ACTION.UNLOCK) {
    return state.lock === null ? "LOCK_REFUSED" : null;
  }
  const locker = (signers[0] ?? "").toLowerCase();
  const waiting = lockWaitUntil(state, locker) !== null;
  const current = state.lock;
  if (
    (!money && waiting) ||
    current?.confirmed === true ||
    (!money && current?.locker === locker)
  ) {
    return "LOCK_REFUSED";
  }
  return null;
}

const timeText = (locale: SupportedLocale, ms: number): string =>
  msText(locale, BigInt(ms));

/**
 * The lock as it stands at `nowMs`, and who waits to lock alone again, in
 * lines for the lock screen: who locked and when, when an unconfirmed lock
 * ends, and when each waiting member may lock again.
 */
export function lockFacts(
  locale: SupportedLocale,
  rules: WalletRulesRead,
  nowMs: number
): readonly Say[] {
  const state = lockAt(rules, nowMs);
  const { members } = rules.policy;
  const { lock } = state;
  const recoveryWaits =
    rules.pending?.kind === "recovery" && rules.pending.appliesAtMs > nowMs;
  const lines: Say[] = [];
  if (lock === null) {
    lines.push({ tone: "dim", key: "transactions.do.lock.state.none" });
  } else if (lock.confirmed) {
    lines.push({
      tone: "warn",
      key: "transactions.do.lock.state.confirmed",
      values: { since: timeText(locale, lock.sinceMs) },
    });
  } else {
    const member = signerName(locale, members, lock.locker);
    const since = timeText(locale, lock.sinceMs);
    lines.push(
      recoveryWaits || lock.lapseAtMs === null
        ? {
            tone: "warn",
            key: "transactions.do.lock.state.held",
            values: { member, since },
          }
        : {
            tone: "warn",
            key: "transactions.do.lock.state.one",
            values: { member, since, lapse: timeText(locale, lock.lapseAtMs) },
          }
    );
  }
  for (const entry of [...state.cooldown].sort(
    (a, b) => a.untilMs - b.untilMs
  )) {
    lines.push({
      tone: "dim",
      key: "transactions.do.lock.waits",
      values: {
        member: signerName(locale, members, entry.member),
        time: timeText(locale, entry.untilMs),
      },
    });
  }
  return lines;
}

/**
 * A note for the member picker: when a member that must wait can lock the
 * wallet alone again; null for one that needn't wait.
 */
export const lockWaitNote =
  (locale: SupportedLocale, state: LockState) =>
  (member: RuleMember): string | null => {
    const until =
      member.address === null ? null : lockWaitUntil(state, member.address);
    return until === null
      ? null
      : t(locale, "transactions.do.lock.waits.short", {
          time: timeText(locale, until),
        });
  };

/**
 * WALLET_LOCK's refusals in the words its record gives them, except two
 * the do screen says itself: a member signing twice, refused before any
 * block, and signers short of the rules, where the screen says who can
 * lock and unlock.
 */
const LOCK_REFUSALS: Readonly<Record<string, MessageKey>> = {
  SIGNER_THRESHOLD: "transactions.do.lock.signers",
  KEY_NOT_BOUND: "transactions.records.refused.KEY_NOT_BOUND",
  SIGNATURE_LIST: "transactions.do.member.signedTwice",
  LOCK_REFUSED: "transactions.records.WALLET_LOCK.refused.LOCK_REFUSED",
};

/**
 * A WALLET_LOCK the chain would refuse, said before any draft is asked
 * for; null when the chain would take it. A wallet with no rules of its
 * own is told so.
 */
export function walletLockGuard(input: {
  readonly action: number;
  readonly rules: WalletRulesRead | null;
  readonly signers: readonly string[];
  readonly nowMs: number;
}): Say | null {
  if (input.rules === null) {
    return { tone: "bad", key: "transactions.do.lock.noRules" };
  }
  const problem = walletLockProblem(input);
  const key = problem === null ? undefined : LOCK_REFUSALS[problem];
  return key === undefined ? null : { tone: "bad", key };
}
