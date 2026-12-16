import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { LOCK_ACTION } from "@/lib/chain/codec/walletOps";
import type { Say } from "@/lib/chain-transactions/send";

import { meetsMinimal, membersIn, RULE_CLASS, signerSet } from "./policyRules";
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
const LOCK_COOLDOWN_MS = 7 * 86_400_000;

/** The lock and who waits, as they stand at a time after the read. */
interface LockState {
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

/** The chain's names for why it would refuse a WALLET_LOCK. */
type LockProblem =
  | "SIGNER_THRESHOLD"
  | "KEY_NOT_BOUND"
  | "SIGNATURE_LIST"
  | "LOCK_REFUSED";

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
}): LockProblem | null {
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

/**
 * WALLET_LOCK's refusals in the words its record gives them, except two
 * the do screen says itself: a member signing twice, refused before any
 * block, and signers short of the rules, where the screen says who can
 * lock and unlock. Each problem has its words, so none is passed over.
 */
const LOCK_REFUSALS: Readonly<Record<LockProblem, MessageKey>> = {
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
  return problem === null ? null : { tone: "bad", key: LOCK_REFUSALS[problem] };
}
