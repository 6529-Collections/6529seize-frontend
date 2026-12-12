import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { PROPOSAL_ACT } from "@/lib/chain/codec/sharedOps";
import { refusalKey } from "@/lib/chain-transactions/records";
import { msText } from "@/lib/chain-transactions/records/format";
import type { Say } from "@/lib/chain-transactions/send";

import { policyAt } from "./policyChange";
import {
  MEMBER_KIND,
  meetsMinimal,
  memberOf,
  RULE_CLASS,
  runOf,
  signerSet,
  stopClass,
} from "./policyRules";
import type { RuleNode } from "./policyRules";
import type {
  ProposalClosed,
  ProposalKind,
  ProposalRead,
  ProposalRow,
  SharedAccountRead,
} from "./shared";
import type { WalletRulesRead } from "./walletRules";

/**
 * A shared wallet's proposals, as the 6529 chain judges them before they
 * are signed (chain-tx `wallet_rules.rs` `judge` and `approval_class`,
 * chain-exec `proposal_actions.rs` `create2`, `step9_approve3`,
 * `approve3` and `execute3`), over the shared wallet and the proposal as
 * the page read them. Each problem is named as the chain's refusal is,
 * in the order it checks them; the page says each one in plain words.
 * What the read can't tell, such as whether a new member has signed on
 * the chain before, is the chain's to say.
 */

/** A proposal's action that changes the rules, not a payment. */
const changesRules = (kind: ProposalKind): boolean =>
  kind === "changeRules" || kind === "recovery" || kind === "stopChange";

/**
 * The class of a member wallet's own rules its answer is judged by: a
 * payment's MONEY, new rules' POLICY, a recovery's RECOVERY, a cancel's
 * STOP (or POLICY without one).
 */
function approvalClass(kind: ProposalKind, nodes: readonly RuleNode[]): number {
  if (kind === "changeRules") {
    return RULE_CLASS.POLICY;
  }
  if (kind === "recovery") {
    return RULE_CLASS.RECOVERY;
  }
  return kind === "stopChange" ? stopClass(nodes) : RULE_CLASS.MONEY;
}

/** The member of the shared wallet's rules a wallet answers as, by index. */
function memberIndexOf(proposal: ProposalRead, wallet: string): number {
  const wanted = wallet.toLowerCase();
  return proposal.members.findIndex((member) => member.address === wanted);
}

const closedKey = (row: ProposalRow): MessageKey =>
  `transactions.do.approve.closed.${row.closed ?? "other"}` as MessageKey;

/**
 * Why a proposal takes no more answers at `nowMs`: as read, or "expired"
 * once its end has passed since; null while it takes them.
 */
export const proposalClosedAt = (
  row: ProposalRow,
  nowMs: number
): ProposalClosed | null =>
  row.closed ?? (row.expiresMs <= nowMs ? "expired" : null);

function refused(op: string, name: string): Say | null {
  const key = refusalKey(op, { name });
  return key === null ? null : { tone: "bad", key };
}

// ------------------------------------------------------------ PROPOSAL_APPROVE

export interface ProposalAnswerInput {
  readonly proposal: ProposalRead;
  /** PROPOSAL_ACT: approve, take back, or close. */
  readonly act: number;
  /** The member wallet that answers. */
  readonly wallet: string;
  /** Its own rules; null for a wallet that signs alone with its own key. */
  readonly walletRules: WalletRulesRead | null;
  /** The key addresses that sign for it, entry 0's first. */
  readonly signers: readonly string[];
  readonly nowMs: number;
}

/**
 * Why the chain would refuse this answer, or null:
 * - KEY_NOT_BOUND, SIGNATURE_LIST, SIGNER_THRESHOLD: the wallet's own
 *   rules (a signer no member, a helper, one signing twice, or not a
 *   minimal set of the class the action needs);
 * - KEY_NOT_BOUND, also: a key that is another member's own wallet;
 * - KEY_IN_USE: a key another member's counting approval signed with;
 * - CLOSED: the proposal takes no more answers;
 * - NOT_MEMBER: an approval of a change of rules by a wallet that isn't
 *   one of the shared wallet's members;
 * - CLOSE_PAYMENT, CLOSE_NOT_CREATOR, CLOSE_APPROVED: only the member who
 *   proposed a change of rules closes it, and only while no other member
 *   approved it.
 */
export type ProposalAnswerProblem =
  | "KEY_NOT_BOUND"
  | "SIGNATURE_LIST"
  | "SIGNER_THRESHOLD"
  | "KEY_IN_USE"
  | "CLOSED"
  | "NOT_MEMBER"
  | "CLOSE_PAYMENT"
  | "CLOSE_NOT_CREATOR"
  | "CLOSE_APPROVED";

/** What the answering wallet's own rules say of its signers, or null. */
function ownSignersProblem(
  input: ProposalAnswerInput
): ProposalAnswerProblem | null {
  const { proposal, walletRules, signers, nowMs } = input;
  if (walletRules === null) {
    return signers.length > 1 ? "SIGNATURE_LIST" : null;
  }
  const policy = policyAt(walletRules, nowMs);
  const signed = signerSet(policy.members, signers, false);
  if (!signed.ok) {
    return signed.problem;
  }
  const ruleClass = approvalClass(proposal.pair.kind, policy.nodes);
  return meetsMinimal(policy.nodes, ruleClass, signed.set)
    ? null
    : "SIGNER_THRESHOLD";
}

/**
 * Why a close would be refused: only the member who proposed a change of
 * rules closes it, and only while no other member approved it.
 */
function closeProblem(
  proposal: ProposalRead,
  wallet: string,
  others: ProposalRead["members"]
): ProposalAnswerProblem | null {
  if (!changesRules(proposal.pair.kind)) {
    return "CLOSE_PAYMENT";
  }
  if (proposal.creator !== wallet.toLowerCase()) {
    return "CLOSE_NOT_CREATOR";
  }
  return others.some((member) => member.approved) ? "CLOSE_APPROVED" : null;
}

export function proposalAnswerProblem(
  input: ProposalAnswerInput
): ProposalAnswerProblem | null {
  const { proposal, act, wallet, signers, nowMs } = input;
  const kind = proposal.pair.kind;
  const own = ownSignersProblem(input);
  if (own !== null) {
    return own;
  }
  const self = memberIndexOf(proposal, wallet);
  const others = proposal.members.filter((_, i) => i !== self);
  const keys = signers.map((signer) => signer.toLowerCase());
  if (keys.some((key) => others.some((member) => member.address === key))) {
    return "KEY_NOT_BOUND";
  }
  const held = others.filter((member) => member.counts);
  if (keys.some((key) => held.some((member) => member.keys.includes(key)))) {
    return "KEY_IN_USE";
  }
  if (proposalClosedAt(proposal, nowMs) !== null) {
    return "CLOSED";
  }
  if (act === PROPOSAL_ACT.APPROVE && changesRules(kind) && self < 0) {
    return "NOT_MEMBER";
  }
  return act === PROPOSAL_ACT.CLOSE
    ? closeProblem(proposal, wallet, others)
    : null;
}

const ANSWER_KEYS: Readonly<
  Partial<Record<ProposalAnswerProblem, MessageKey>>
> = {
  SIGNATURE_LIST: "transactions.do.member.signedTwice",
  KEY_IN_USE: "transactions.do.approve.keyInUse",
  NOT_MEMBER: "transactions.do.approve.notMember",
  CLOSE_PAYMENT: "transactions.do.approve.close.payment",
  CLOSE_NOT_CREATOR: "transactions.do.approve.close.notCreator",
  CLOSE_APPROVED: "transactions.do.approve.close.approved",
};

export function proposalAnswerGuard(input: ProposalAnswerInput): Say | null {
  const problem = proposalAnswerProblem(input);
  if (problem === null) {
    return null;
  }
  if (problem === "CLOSED") {
    const closed = proposalClosedAt(input.proposal, input.nowMs) ?? "other";
    return { tone: "bad", key: closedKey({ ...input.proposal, closed }) };
  }
  const key = ANSWER_KEYS[problem];
  return key === undefined
    ? refused("PROPOSAL_APPROVE", problem)
    : { tone: "bad", key };
}

// ------------------------------------------------------------ PROPOSAL_EXECUTE

/** Why carrying it out would be refused (CLOSED, NOT_YET), or null. */
export function proposalExecuteProblem(
  proposal: ProposalRead,
  nowMs: number
): "CLOSED" | "NOT_YET" | null {
  if (
    proposalClosedAt(proposal, nowMs) !== null ||
    proposal.execute === "closed"
  ) {
    return "CLOSED";
  }
  return proposal.execute === "notYet" ? "NOT_YET" : null;
}

/** What carrying it out does now, or why the chain would refuse it. */
export function proposalExecuteSay(proposal: ProposalRead, nowMs: number): Say {
  const problem = proposalExecuteProblem(proposal, nowMs);
  if (problem === "CLOSED") {
    const closed = proposalClosedAt(proposal, nowMs) ?? "other";
    return { tone: "bad", key: closedKey({ ...proposal, closed }) };
  }
  if (problem === "NOT_YET") {
    return { tone: "bad", key: "transactions.do.execute.notYet" };
  }
  return proposal.execute === "startsWait"
    ? { tone: "warn", key: "transactions.do.execute.startsWait" }
    : { tone: "ok", key: "transactions.do.execute.carriesOut" };
}

// ------------------------------------------------------------ PROPOSAL_CREATE

export interface ProposalCreateInput {
  readonly account: SharedAccountRead;
  readonly kind: ProposalKind;
  /** The wallet that signs the proposal. */
  readonly creator: string;
  readonly expiresAt: number;
  readonly nowMs: number;
  /** The longest a proposal stays open (GET /v1/ops `maxProposalMs`). */
  readonly maxProposalMs: number;
  /** The shared wallet's proposals, as read. */
  readonly proposals: readonly ProposalRow[];
}

/**
 * Why the chain would refuse this proposal, or null, in its handler's
 * order:
 * - NO_RULES: the shared wallet has no rules;
 * - NO_RECOVERY_RULE: a recovery, and its rules have no RECOVERY rule;
 * - PAYMENTS_DIRECT: a payment, and its members sign payments together,
 *   with no proposal;
 * - EXPIRES_PAST, EXPIRES_TOO_LATE: the proposal's end isn't after now,
 *   or is past the longest a proposal stays open;
 * - NOT_MEMBER: a change of rules by a wallet that isn't a member;
 * - ONE_OPEN: a change of rules by a member that has one open already.
 */
export type ProposalCreateProblem =
  | "NO_RULES"
  | "NO_RECOVERY_RULE"
  | "PAYMENTS_DIRECT"
  | "EXPIRES_PAST"
  | "EXPIRES_TOO_LATE"
  | "NOT_MEMBER"
  | "ONE_OPEN";

export function proposalCreateProblem(
  input: ProposalCreateInput
): ProposalCreateProblem | null {
  const { account, kind, creator, expiresAt, nowMs, maxProposalMs } = input;
  const policy = account.policy;
  if (policy === null) {
    return "NO_RULES";
  }
  if (
    kind === "recovery" &&
    runOf(policy.nodes, RULE_CLASS.RECOVERY).length === 0
  ) {
    return "NO_RECOVERY_RULE";
  }
  if (kind === "payment" && !policy.paymentsByProposal) {
    return "PAYMENTS_DIRECT";
  }
  if (expiresAt <= nowMs) {
    return "EXPIRES_PAST";
  }
  if (expiresAt - nowMs > maxProposalMs) {
    return "EXPIRES_TOO_LATE";
  }
  if (changesRules(kind)) {
    if (memberOf(policy.members, creator)?.kind !== MEMBER_KIND.WALLET) {
      return "NOT_MEMBER";
    }
    const mine = creator.toLowerCase();
    const open = input.proposals.some(
      (row) =>
        proposalClosedAt(row, nowMs) === null &&
        changesRules(row.pair.kind) &&
        row.creator === mine
    );
    if (open) {
      return "ONE_OPEN";
    }
  }
  return null;
}

const CREATE_KEYS: Readonly<Record<ProposalCreateProblem, MessageKey>> = {
  NO_RULES: "transactions.do.propose.noRules",
  NO_RECOVERY_RULE: "transactions.do.propose.noRecoveryRule",
  PAYMENTS_DIRECT: "transactions.do.propose.paymentsDirect",
  EXPIRES_PAST: "transactions.do.propose.expiresPast",
  EXPIRES_TOO_LATE: "transactions.do.propose.expiresTooLate",
  NOT_MEMBER: "transactions.do.propose.notMember",
  ONE_OPEN: "transactions.do.propose.oneOpen",
};

export function proposalCreateGuard(
  locale: SupportedLocale,
  input: ProposalCreateInput
): Say | null {
  const problem = proposalCreateProblem(input);
  if (problem === null) {
    return null;
  }
  const key = CREATE_KEYS[problem];
  return problem === "EXPIRES_TOO_LATE"
    ? {
        tone: "bad",
        key,
        values: {
          time: msText(locale, BigInt(input.nowMs + input.maxProposalMs)),
        },
      }
    : { tone: "bad", key };
}
