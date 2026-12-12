import "@/i18n/namespaces/transactions";

import { amountText, figureText } from "./format";
import type { BodyReader, FieldSpec, OpWords, RecordSay } from "./types";

/**
 * Money, wallet safety and shared wallets: transfers and claims, signing
 * rules, recovery, a wallet's lock, shared wallets' proposals, escrows,
 * fee sponsors and paid channels. Words in
 * i18n/messages/transactions.records.money.en-US.json.
 */

/** BALANCE_TRANSFER's recipient kind: 2 an address (1 an identity, before rule version 7). */
const RECIPIENT_ADDRESS = 2n;

/** Fees are paid in the currency, so a fee limit is $fake6529. */
const FEE: FieldSpec = { show: "amount" };
/** A fee limit where 0 means there is none. */
const FEE_OR_NONE: FieldSpec = {
  show: "amount",
  format: (value) =>
    value === "0" || value === 0
      ? { words: "transactions.records.words.none" }
      : null,
};

/** PROPOSAL_APPROVE's acts (opVersion 3), by number. */
const APPROVAL_ACTS = new Map<bigint, string>([
  [1n, "approve"],
  [2n, "withdraw"],
  [3n, "cancel"],
]);

/** The proposals a member answers, by the opType of the action each carries. */
const PROPOSAL_KINDS = new Map<bigint, string>([
  [0x0901n, "payment"], // BALANCE_TRANSFER
  [0x0105n, "rules"], // POLICY_SET
  [0x0106n, "recovery"], // RECOVERY_START
  [0x010bn, "cancel"], // POLICY_CANCEL
]);

const KIND_VARIANTS = [...PROPOSAL_KINDS.values()];

const APPROVAL_VARIANTS = ["approve", "withdraw", "cancel"].flatMap((act) => [
  act,
  ...KIND_VARIANTS.map((kind) => `${act}.${kind}`),
]);

/**
 * PROPOSAL_CREATE and PROPOSAL_EXECUTE: the kind of action the proposal
 * carries, by the opType the body names. PROPOSAL_EXECUTE at opVersion 1
 * names none: it carries out a payment, the one action proposals had
 * then. A kind the page doesn't know has the plain sentence.
 */
function proposalSays(body: BodyReader): RecordSay | null {
  const firstForm = Array.isArray(body.raw("repReads"));
  const opType = body.int("opType") ?? (firstForm ? 0x0901n : null);
  const kind = opType === null ? undefined : PROPOSAL_KINDS.get(opType);
  return kind === undefined ? null : { variant: kind, values: {} };
}

/**
 * PROPOSAL_APPROVE: what the member did, and to which kind of proposal.
 * opVersion 1 only approves; opVersion 3 names its act and carries the
 * proposal's action. An act the page doesn't know has the plain sentence.
 */
function approvalSays(body: BodyReader): RecordSay | null {
  const act = body.int("act");
  if (act === null) {
    return Array.isArray(body.raw("approvals"))
      ? { variant: "approve", values: {} }
      : null;
  }
  const did = APPROVAL_ACTS.get(act);
  if (did === undefined) {
    return null;
  }
  const opType = body.int("opType");
  const kind = opType === null ? undefined : PROPOSAL_KINDS.get(opType);
  return {
    variant: kind === undefined ? did : `${did}.${kind}`,
    values: {},
  };
}

export const MONEY_RECORDS: Readonly<Record<string, OpWords>> = {
  BALANCE_TRANSFER: {
    group: "base",
    variants: ["to"],
    // $fake6529 only for the currency; a token's transfer says it plainly,
    // with the token and its units in the details.
    says: (body, ctx): RecordSay | null => {
      const amount = body.int("amount");
      const to = body.account("recipient");
      const currency = ctx.currency ?? null;
      return amount === null ||
        to === null ||
        body.int("recipientKind") !== RECIPIENT_ADDRESS ||
        body.word("assetId") !== currency?.toLowerCase()
        ? null
        : {
            variant: "to",
            values: {
              amount: amountText(ctx.locale, amount),
              to: { account: to },
            },
          };
    },
    fields: { recipientKind: { show: "hidden" } },
  },
  PENDING_CLAIM: {
    group: "base",
    variants: ["count"],
    says: (body, ctx): RecordSay | null => {
      const n = body.list("pendingIds")?.length ?? 0;
      return n > 0
        ? {
            variant: "count",
            values: { count: figureText(ctx.locale, BigInt(n)) },
          }
        : null;
    },
  },
  SHARED_CREATE: { group: "money", refused: ["MEMBER_UNPROVEN"] },
  POLICY_SET: {
    group: "money",
    // opVersion 2, a wallet's own rules: its daily limit, how long a
    // recovery of it waits, and who may stop a recovery alone.
    fields: {
      dailyLimit: dailyLimit(
        "transactions.records.POLICY_SET.fields.dailyLimit"
      ),
      recoveryDelayDays: recoveryWait(
        "transactions.records.POLICY_SET.fields.recoveryDelayDays"
      ),
      soloStop: soloStop("transactions.records.POLICY_SET.fields.soloStop"),
    },
    refused: [
      "SIGNER_THRESHOLD",
      "KEY_NOT_BOUND",
      "RECOVERY_PENDING",
      "MEMBER_UNPROVEN",
    ],
  },
  POLICY_CANCEL: {
    group: "money",
    refused: ["NOT_FOUND", "SIGNER_THRESHOLD", "KEY_NOT_BOUND"],
  },
  RECOVERY_START: {
    group: "money",
    refused: ["SIGNER_THRESHOLD", "KEY_NOT_BOUND", "MEMBER_UNPROVEN"],
    // opVersion 2: the rules the wallet has once the recovery applies, and
    // who started it. The recovery's own wait is the rules in force's.
    fields: {
      dailyLimit: dailyLimit(
        "transactions.records.RECOVERY_START.fields.dailyLimit"
      ),
      recoveryDelayDays: recoveryWait(
        "transactions.records.RECOVERY_START.fields.recoveryDelayDays"
      ),
      soloStop: soloStop("transactions.records.RECOVERY_START.fields.soloStop"),
      starters: {
        show: "number",
        label: "transactions.records.RECOVERY_START.fields.starters",
        format: (value, ctx) => {
          const count = startersOf(value);
          return count === null
            ? null
            : {
                words:
                  count === 1n
                    ? "transactions.records.RECOVERY_START.fields.starters.one"
                    : "transactions.records.RECOVERY_START.fields.starters.other",
                values: { count: figureText(ctx.locale, count) },
              };
        },
        when: (body) => startersOf(body.raw("starters")) !== null,
      },
    },
  },
  WALLET_LOCK: {
    group: "money",
    refused: ["LOCK_REFUSED", "SIGNER_THRESHOLD", "KEY_NOT_BOUND"],
  },
  PROPOSAL_CREATE: {
    group: "money",
    refused: [
      "NOT_PROPOSAL_MODE",
      "RULE_NOT_MET",
      "LIMIT",
      "CREATOR_NOT_ELIGIBLE",
      "TOO_MANY_PROPOSALS",
    ],
    variants: KIND_VARIANTS,
    says: proposalSays,
  },
  PROPOSAL_APPROVE: {
    group: "money",
    refused: [
      "PROPOSAL_CLOSED",
      "PROPOSAL_APPROVAL_INVALID",
      "APPROVAL_FORM",
      "KEY_IN_USE",
      "SIGNER_THRESHOLD",
      "KEY_NOT_BOUND",
    ],
    variants: APPROVAL_VARIANTS,
    says: approvalSays,
    fields: {
      // opVersion 3, a member's own answer: 1 approve, 2 take its approval
      // back, 3 cancel (its creator, on a change of rules no one else
      // approved yet).
      act: {
        show: "enum",
        label: "transactions.records.PROPOSAL_APPROVE.fields.act",
        words: {
          "1": "transactions.records.PROPOSAL_APPROVE.fields.act.approve",
          "2": "transactions.records.PROPOSAL_APPROVE.fields.act.withdraw",
          "3": "transactions.records.PROPOSAL_APPROVE.fields.act.cancel",
        },
        when: (body) => {
          const act = body.int("act");
          return act !== null && act >= 1n && act <= 3n;
        },
      },
    },
  },
  PROPOSAL_EXECUTE: {
    group: "money",
    refused: [
      "PROPOSAL_CLOSED",
      "RULE_NOT_MET",
      "APPROVAL_FORM",
      "ACTION_OUT_OF_BOUNDS",
    ],
    variants: KIND_VARIANTS,
    says: proposalSays,
  },
  ESCROW_CREATE: {
    group: "money",
    fields: {
      target: {
        show: "money",
        label: "transactions.records.ESCROW_CREATE.fields.target",
      },
    },
  },
  ESCROW_FUND: { group: "money" },
  ESCROW_RELEASE: { group: "money" },
  ESCROW_REFUND: { group: "money" },
  ESCROW_CANCEL: { group: "money" },
  FEE_SPONSOR_SET: {
    group: "money",
    fields: {
      perActionCap: FEE,
      perBeneficiaryCap: FEE_OR_NONE,
      totalCap: FEE,
      perBeneficiaryDayCap: FEE_OR_NONE,
    },
  },
  FEE_SPONSOR_REVOKE: { group: "money" },
  CHANNEL_OPEN: { group: "money" },
  CHANNEL_CLAIM: { group: "money" },
  CHANNEL_CLOSE_COOP: { group: "money" },
  // Not on the Transactions page's list; a block can still hold them.
  PAYMENT_HOLD: { group: "money" },
  PAYOUT_SET: {
    group: "money",
    fields: { validatorKeyId: { show: "hidden" } },
  },
};

// The words of a wallet's rules at opVersion 2, which POLICY_SET and
// RECOVERY_START both carry. Function declarations, so the table above
// can use them.

type FieldWords = NonNullable<OpWords["fields"]>[string];
type Label = NonNullable<FieldWords["label"]>;

/** A whole number as a body holds it: a decimal string or a safe number. */
function wholeOf(value: unknown): bigint | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  }
  return typeof value === "string" && /^\d{1,39}$/.test(value)
    ? BigInt(value)
    : null;
}

/**
 * The most the wallet's everyday signer sends alone each day. The chain
 * counts only payments in the currency against it, so it is $fake6529.
 */
function dailyLimit(label: Label): FieldWords {
  return { show: "amount", label };
}

/** How many days a recovery waits once started (the chain takes 2 to 30). */
function recoveryWait(label: Label): FieldWords {
  return {
    show: "number",
    label,
    format: (value, ctx) => {
      const days = wholeOf(value);
      return days === null
        ? null
        : {
            words:
              days === 1n
                ? "transactions.records.POLICY_SET.fields.recoveryDelayDays.one"
                : "transactions.records.POLICY_SET.fields.recoveryDelayDays.other",
            values: { count: figureText(ctx.locale, days) },
          };
    },
  };
}

/**
 * Who may stop a recovery alone, once in 30 days: a member of these rules,
 * by its place in them from 1, or no one (255). Rules hold at most 16
 * members; any other value is hidden.
 */
function soloStop(label: Label): FieldWords {
  const noOne = 255n;
  const memberOf = (value: unknown): bigint | null => {
    const n = wholeOf(value);
    return n !== null && (n === noOne || n < 16n) ? n : null;
  };
  return {
    show: "number",
    label,
    format: (value, ctx) => {
      const n = memberOf(value);
      if (n === null) {
        return null;
      }
      return n === noOne
        ? { words: "transactions.records.POLICY_SET.fields.soloStop.none" }
        : {
            words: "transactions.records.POLICY_SET.fields.soloStop.member",
            values: { number: figureText(ctx.locale, n + 1n) },
          };
    },
    when: (body) => memberOf(body.raw("soloStop")) !== null,
  };
}

/**
 * How many members started a recovery: its `starters` has a bit for each,
 * over the 16 members the rules in force can hold. None is no recovery.
 */
function startersOf(value: unknown): bigint | null {
  const mask = wholeOf(value);
  if (mask === null || mask === 0n || mask > 0xffffn) {
    return null;
  }
  let count = 0n;
  for (let rest = mask; rest > 0n; rest >>= 1n) {
    count += rest & 1n;
  }
  return count;
}
