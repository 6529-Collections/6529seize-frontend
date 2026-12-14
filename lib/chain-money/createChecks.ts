import type { Hex } from "viem";

import { checksumOk } from "@/lib/chain-transactions/send";

import {
  ESCROW_CONTROLLER,
  ESCROW_PAYOUTS_MAX,
  ESCROW_TEMPLATE,
  MEMBER_KIND,
  SPONSOR_FLAGS,
  SPONSOR_LIST_MAX,
  type EscrowCreateBody,
  type FeeSponsorSetBody,
} from "./ops";
import { NOT_SPONSORED } from "./sponsorGuards";

/**
 * The checks a new escrow and a new fee sponsorship must pass before the
 * chain takes them (their step 6: chain-tx `escrow.rs` check_create and
 * `sponsor.rs` check_set, release 0.31.12), in the same field order, so
 * the first problem a form shows is the one the chain would name. These
 * are the only checks of these rules before signing: the gateway's draft
 * runs step 6 for handle claims and new identities only. A mixed-case
 * address must have its checksum right, as Send's does.
 */

const DAY_MS = 86_400_000;

/**
 * The rule set's bounds these checks use. GET /v1/ops doesn't serve them;
 * these are the values rule version 11 put in force and rule versions 16
 * and 17 keep (chain-tx `rules.rs` SUPPLY_CAP, `escrow.rs` ENTRY, `sponsor.rs`
 * entry). A later rule version may change one, so a screen that checks an
 * amount with them is offered only up to MONEY_BOUNDS_RULE_VERSION; past
 * it, the chain checks the amount when the transaction runs.
 */
interface MoneyBounds {
  /** The most any one amount may be: the supply cap, 21 billion. */
  readonly maxAmount: bigint;
  /** The latest an escrow's deadline may be, after the transaction's start. */
  readonly maxEscrowMs: number;
  /** The least time between a prize's result and its deadline. */
  readonly settleMarginMs: number;
  /** The latest a sponsorship may end, after the transaction's start. */
  readonly maxSponsorMs: number;
}

export const MONEY_BOUNDS: MoneyBounds = {
  maxAmount: 21_000_000_000n * 10n ** 18n,
  maxEscrowMs: 350 * DAY_MS,
  settleMarginMs: 7 * DAY_MS,
  maxSponsorMs: 365 * DAY_MS,
};

/**
 * The latest rule version MONEY_BOUNDS were checked against: the first
 * chain's row 17 (chain-tx `versions.rs` FIRST_CHAIN, the 0.31.14 line).
 * Row 17 opens submission edits, delayed large payments, founder-run
 * champions and co-signing, and changes none of these bounds.
 */
export const MONEY_BOUNDS_RULE_VERSION = 17;

const ZERO_WORD: Hex = `0x${"0".repeat(64)}`;
const ZERO_ADDRESS: Hex = `0x${"0".repeat(40)}`;
/** An address word's first 12 bytes, all zero. */
const ADDRESS_WORD = `0x${"0".repeat(24)}`;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;
const lower = (value: string): Hex => value.toLowerCase() as Hex;
const wordOf = (wallet: Hex): Hex =>
  `0x${"0".repeat(24)}${lower(wallet).slice(2)}`;
/** Code-unit order, as the chain sorts lower-case hex. */
const byText = (a: string, b: string): number => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

// ---------------------------------------------------------------- escrow

/** A held payment: paid out by its controller, or sent back at its deadline. */
export interface HeldEscrowInput {
  readonly kind: "held";
  readonly target: bigint;
  /** What goes in now; the funder may add the rest later. */
  readonly initialAmount: bigint;
  readonly controller: {
    readonly kind: "identity" | "wallet";
    /** The identity's id, or the wallet's address. */
    readonly account: Hex;
  };
  readonly deadline: number;
  /** Where the money goes back to; null for the funder. */
  readonly refundTo: Hex | null;
  /** Each wallet paid, and how much. */
  readonly payouts: readonly { readonly payee: Hex; readonly amount: bigint }[];
}

/** A prize: paid to a decision's winners once its result is counted. */
export interface PrizeEscrowInput {
  readonly kind: "prize";
  readonly target: bigint;
  readonly initialAmount: bigint;
  readonly decisionId: Hex;
  /** The result time it pays on. */
  readonly resultTime: number;
  readonly deadline: number;
  readonly refundTo: Hex | null;
  /** Each place from 1, and how much it wins. */
  readonly payouts: readonly {
    readonly rank: number;
    readonly amount: bigint;
  }[];
}

export type EscrowInput = HeldEscrowInput | PrizeEscrowInput;

/** What a new escrow can't be, in the chain's field order. */
type EscrowCreateProblem =
  | "TARGET_RANGE"
  | "INITIAL_OVER_TARGET"
  | "CONTROLLER_MISSING"
  | "CONTROLLER_CHECKSUM"
  | "DECISION_MISSING"
  | "DEADLINE_PAST"
  | "DEADLINE_TOO_FAR"
  | "DEADLINE_BEFORE_SETTLING"
  | "REFUND_TO_SHAPE"
  | "REFUND_TO_CHECKSUM"
  | "REFUND_TO_SIGNER"
  | "NO_PAYOUTS"
  | "TOO_MANY_PAYOUTS"
  | "PAYOUT_ZERO"
  | "PAYEE_MISSING"
  | "PAYEE_CHECKSUM"
  | "PAYEE_TWICE"
  | "PLACE_RANGE"
  | "PLACE_TWICE"
  | "PAYOUTS_NOT_TARGET";

interface EscrowCheck {
  readonly problem: EscrowCreateProblem;
  /** The payout it is about, from 1 in the order given; 0 for none. */
  readonly item: number;
}

interface CreateContext {
  /** The wallet that signs and funds it. */
  readonly signer: Hex;
  /** When the transaction may first run: the draft's start, in ms. */
  readonly notBefore: number;
  readonly bounds?: MoneyBounds;
}

const problem = (p: EscrowCreateProblem, item = 0): EscrowCheck => ({
  problem: p,
  item,
});

/**
 * A payout's key, what tells it apart from the others (a held payment's
 * payee, a prize's place), or what is wrong with that field.
 */
type PayoutKey =
  | { readonly key: string }
  | { readonly problem: EscrowCreateProblem };

function payeeKey(payee: Hex): PayoutKey {
  const key = lower(payee);
  if (!ADDRESS.test(key) || key === ZERO_ADDRESS) {
    return { problem: "PAYEE_MISSING" };
  }
  return checksumOk(payee) ? { key } : { problem: "PAYEE_CHECKSUM" };
}

const placeKey = (rank: number): PayoutKey =>
  Number.isInteger(rank) && rank >= 1 && rank <= ESCROW_PAYOUTS_MAX
    ? { key: String(rank) }
    : { problem: "PLACE_RANGE" };

interface PayoutItem {
  readonly amount: bigint;
  readonly keyed: PayoutKey;
}

/** What one payout can't be, given the keys of those before it in `seen`. */
function itemProblem(
  item: PayoutItem,
  twice: EscrowCreateProblem,
  seen: Set<string>
): EscrowCreateProblem | null {
  if (item.amount < 1n) {
    return "PAYOUT_ZERO";
  }
  if ("problem" in item.keyed) {
    return item.keyed.problem;
  }
  if (seen.has(item.keyed.key)) {
    return twice;
  }
  seen.add(item.keyed.key);
  return null;
}

function payoutProblem(input: EscrowInput): EscrowCheck | null {
  if (input.payouts.length === 0) {
    return problem("NO_PAYOUTS");
  }
  if (input.payouts.length > ESCROW_PAYOUTS_MAX) {
    return problem("TOO_MANY_PAYOUTS");
  }
  const items: readonly PayoutItem[] =
    input.kind === "held"
      ? input.payouts.map((p) => ({
          amount: p.amount,
          keyed: payeeKey(p.payee),
        }))
      : input.payouts.map((p) => ({
          amount: p.amount,
          keyed: placeKey(p.rank),
        }));
  const twice = input.kind === "held" ? "PAYEE_TWICE" : "PLACE_TWICE";
  const seen = new Set<string>();
  for (const [i, item] of items.entries()) {
    const found = itemProblem(item, twice, seen);
    if (found !== null) {
      return problem(found, i + 1);
    }
  }
  const sum = input.payouts.reduce((total, p) => total + p.amount, 0n);
  return sum === input.target ? null : problem("PAYOUTS_NOT_TARGET");
}

/** A held payment's controller, or a prize's decision and result time. */
function payerProblem(input: EscrowInput): EscrowCreateProblem | null {
  if (input.kind === "held") {
    const { kind, account } = input.controller;
    const ok =
      kind === "wallet"
        ? ADDRESS.test(lower(account)) && lower(account) !== ZERO_ADDRESS
        : WORD.test(lower(account)) && lower(account) !== ZERO_WORD;
    if (!ok) {
      return "CONTROLLER_MISSING";
    }
    return kind === "identity" || checksumOk(account)
      ? null
      : "CONTROLLER_CHECKSUM";
  }
  const decision = lower(input.decisionId);
  const ok =
    WORD.test(decision) &&
    decision !== ZERO_WORD &&
    Number.isSafeInteger(input.resultTime) &&
    input.resultTime > 0;
  return ok ? null : "DECISION_MISSING";
}

function deadlineProblem(
  input: EscrowInput,
  notBefore: number,
  bounds: MoneyBounds
): EscrowCreateProblem | null {
  if (input.deadline <= notBefore) {
    return "DEADLINE_PAST";
  }
  if (input.deadline - notBefore > bounds.maxEscrowMs) {
    return "DEADLINE_TOO_FAR";
  }
  if (
    input.kind === "prize" &&
    input.deadline - input.resultTime < bounds.settleMarginMs
  ) {
    return "DEADLINE_BEFORE_SETTLING";
  }
  return null;
}

/**
 * The first thing the chain would refuse in `input`, or null. The
 * escrow's own reads (an identity controller still a person, a prize's
 * decision with its result time, the funder's balance) are the screen's
 * to check; the chain names those when it runs it.
 */
export function escrowCreateProblem(
  input: EscrowInput,
  ctx: CreateContext
): EscrowCheck | null {
  const bounds = ctx.bounds ?? MONEY_BOUNDS;
  if (input.target < 1n || input.target > bounds.maxAmount) {
    return problem("TARGET_RANGE");
  }
  if (input.initialAmount > input.target) {
    return problem("INITIAL_OVER_TARGET");
  }
  const first =
    payerProblem(input) ??
    deadlineProblem(input, ctx.notBefore, bounds) ??
    refundProblem(input.refundTo, ctx.signer);
  return first === null ? payoutProblem(input) : problem(first);
}

/** Where the money goes back to: an address, and not the signer's own. */
function refundProblem(
  refundTo: Hex | null,
  signer: Hex
): EscrowCreateProblem | null {
  if (refundTo === null) {
    return null;
  }
  if (!ADDRESS.test(lower(refundTo))) {
    return "REFUND_TO_SHAPE";
  }
  if (!checksumOk(refundTo)) {
    return "REFUND_TO_CHECKSUM";
  }
  return lower(refundTo) === lower(signer) ? "REFUND_TO_SIGNER" : null;
}

/**
 * The ESCROW_CREATE body for `input`: a held payment's payees in the
 * chain's order (ascending address), a prize's places ascending. Check
 * `input` with escrowCreateProblem first.
 */
export function escrowCreateBody(
  input: EscrowInput,
  currency: Hex
): EscrowCreateBody {
  const common = {
    assetId: lower(currency),
    target: input.target,
    initialAmount: input.initialAmount,
    deadline: BigInt(input.deadline),
    refundTo: input.refundTo === null ? ZERO_ADDRESS : lower(input.refundTo),
  };
  if (input.kind === "held") {
    const wallet = input.controller.kind === "wallet";
    return {
      template: ESCROW_TEMPLATE.HELD,
      ...common,
      controllerKind: wallet
        ? ESCROW_CONTROLLER.ADDRESS
        : ESCROW_CONTROLLER.IDENTITY,
      controller: wallet
        ? wordOf(input.controller.account)
        : lower(input.controller.account),
      decisionId: ZERO_WORD,
      resultTime: 0n,
      payouts: input.payouts
        .map((p) => ({ rank: 0, payee: lower(p.payee), amount: p.amount }))
        .sort((a, b) => byText(a.payee, b.payee)),
    };
  }
  return {
    template: ESCROW_TEMPLATE.PRIZE,
    ...common,
    controllerKind: ESCROW_CONTROLLER.NONE,
    controller: ZERO_WORD,
    decisionId: lower(input.decisionId),
    resultTime: BigInt(input.resultTime),
    payouts: input.payouts
      .map((p) => ({ rank: p.rank, payee: ZERO_ADDRESS, amount: p.amount }))
      .sort((a, b) => a.rank - b.rank),
  };
}

// ---------------------------------------------------------- fee sponsors

/** What a new sponsorship can't be, in the chain's field order. */
type SponsorSetProblem =
  | "NO_BENEFICIARIES"
  | "TOO_MANY_BENEFICIARIES"
  | "BENEFICIARY_MISSING"
  | "BENEFICIARY_SELF"
  | "NO_OPS"
  | "TOO_MANY_OPS"
  | "OP_NOT_SPONSORED"
  | "PER_ACTION_RANGE"
  | "PER_BENEFICIARY_RANGE"
  | "TOTAL_RANGE"
  | "DAY_RANGE"
  | "DAY_FAIL_RANGE"
  | "FAILURES_NEED_CAP"
  | "FAIL_CAP_UNUSED"
  | "TIPS_NEED_DAY_CAP"
  | "FLAGS"
  | "ENDS_PAST"
  | "ENDS_TOO_FAR";

/**
 * Each beneficiary in turn, as the chain reads them: a known kind and a
 * value, a wallet one an address other than the sponsor's own.
 */
function beneficiaryProblem(
  body: FeeSponsorSetBody,
  signer: Hex
): SponsorSetProblem | null {
  if (body.beneficiaries.length === 0) {
    return "NO_BENEFICIARIES";
  }
  if (body.beneficiaries.length > SPONSOR_LIST_MAX.BENEFICIARIES) {
    return "TOO_MANY_BENEFICIARIES";
  }
  const self = wordOf(signer);
  for (const m of body.beneficiaries) {
    const value = lower(m.value);
    const known =
      m.kind === MEMBER_KIND.IDENTITY ||
      (m.kind === MEMBER_KIND.ADDRESS && value.startsWith(ADDRESS_WORD));
    if (!known || value === ZERO_WORD) {
      return "BENEFICIARY_MISSING";
    }
    if (m.kind === MEMBER_KIND.ADDRESS && value === self) {
      return "BENEFICIARY_SELF";
    }
  }
  return null;
}

function opsProblem(
  body: FeeSponsorSetBody,
  running: ReadonlySet<number>
): SponsorSetProblem | null {
  if (body.ops.length === 0) {
    return "NO_OPS";
  }
  if (body.ops.length > SPONSOR_LIST_MAX.OPS) {
    return "TOO_MANY_OPS";
  }
  if (body.ops.some((c) => NOT_SPONSORED.has(c) || !running.has(c))) {
    return "OP_NOT_SPONSORED";
  }
  return null;
}

function capProblem(
  body: FeeSponsorSetBody,
  most: bigint
): SponsorSetProblem | null {
  if (body.perActionCap < 1n || body.perActionCap > most) {
    return "PER_ACTION_RANGE";
  }
  if (body.perBeneficiaryCap > most) {
    return "PER_BENEFICIARY_RANGE";
  }
  if (body.totalCap < 1n || body.totalCap > most) {
    return "TOTAL_RANGE";
  }
  if (body.perBeneficiaryDayCap > most) {
    return "DAY_RANGE";
  }
  if (body.perBeneficiaryDayFailCap > most) {
    return "DAY_FAIL_RANGE";
  }
  return null;
}

/** A failure cap exactly when it pays for failed transactions too. */
function flagsProblem(body: FeeSponsorSetBody): SponsorSetProblem | null {
  const failures = (body.flags & SPONSOR_FLAGS.FAILURES) !== 0;
  const failCap = body.perBeneficiaryDayFailCap > 0n;
  if (failures && !failCap) {
    return "FAILURES_NEED_CAP";
  }
  if (!failures && failCap) {
    return "FAIL_CAP_UNUSED";
  }
  const flags: readonly number[] = Object.values(SPONSOR_FLAGS);
  if (!flags.includes(body.flags)) {
    return "FLAGS";
  }
  if (
    body.flags === SPONSOR_FLAGS.FAILURES_AND_TIPS &&
    body.perBeneficiaryDayCap === 0n
  ) {
    return "TIPS_NEED_DAY_CAP";
  }
  return null;
}

/**
 * The first thing the chain would refuse in sponsorship `body`, or null.
 * `running` is every operation code the chain runs now (GET /v1/ops). The
 * sponsor's balance and each identity it names are the screen's reads.
 */
export function sponsorSetProblem(
  body: FeeSponsorSetBody,
  ctx: CreateContext & { readonly running: ReadonlySet<number> }
): SponsorSetProblem | null {
  const bounds = ctx.bounds ?? MONEY_BOUNDS;
  const first =
    beneficiaryProblem(body, ctx.signer) ??
    opsProblem(body, ctx.running) ??
    capProblem(body, bounds.maxAmount) ??
    flagsProblem(body);
  if (first !== null) {
    return first;
  }
  const ends = Number(body.expiresAt);
  if (ends <= ctx.notBefore) {
    return "ENDS_PAST";
  }
  if (ends - ctx.notBefore > bounds.maxSponsorMs) {
    return "ENDS_TOO_FAR";
  }
  return null;
}
