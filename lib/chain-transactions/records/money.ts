import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import { amountText, figureText } from "./format";
import { say } from "./parts";
import {
  bodyReader,
  type BodyReader,
  type FieldSpec,
  isZeroWord,
  type OpWords,
  type RecordPart,
  type RecordSay,
  type SayContext,
} from "./types";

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

/** POLICY_CANCEL's kinds a sentence names (walletOps CANCEL_KIND). */
const CANCEL_KINDS = new Map<bigint, string>([
  [1n, "weakening"],
  [2n, "recovery"],
]);

/** WALLET_LOCK's actions (walletOps LOCK_ACTION). */
const LOCK_ACTIONS = new Map<bigint, string>([
  [1n, "lock"],
  [2n, "unlock"],
]);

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
  SHARED_CREATE: {
    group: "money",
    refused: ["MEMBER_UNPROVEN"],
    // Its member wallets, each by its whole address, and whether every
    // one of them approves each payment and each change to its rules, as
    // the Transactions page's shared wallets do.
    variants: ["members", "everyMember"],
    says: (body, ctx) => {
      const members = membersText(body, ctx);
      if (members === null) {
        return null;
      }
      return say(everyMemberApproves(body) ? "everyMember" : "members", {
        members,
      });
    },
    fields: { members: memberList() },
  },
  POLICY_SET: {
    group: "money",
    // opVersion 2, a wallet's own rules: its members, each by its whole
    // address, who may stop a recovery alone, its daily limit and how
    // long a recovery of it waits. opVersion 1, an identity's rules, has
    // no `soloStop` and keeps the plain sentence.
    variants: ["members"],
    says: rulesSays({
      member: "transactions.records.POLICY_SET.solo.member",
      none: "transactions.records.POLICY_SET.solo.none",
    }),
    fields: {
      members: memberList(),
      dailyLimit: dailyLimit(
        "transactions.records.POLICY_SET.fields.dailyLimit"
      ),
      recoveryDelayDays: recoveryWait(
        "transactions.records.POLICY_SET.fields.recoveryDelayDays"
      ),
      soloStop: soloStop("transactions.records.POLICY_SET.fields.soloStop"),
    },
    refused: ["RECOVERY_PENDING", "MEMBER_UNPROVEN", "POLICY_ON_MEMBER"],
  },
  POLICY_CANCEL: {
    group: "money",
    refused: ["NOT_FOUND"],
    // What it cancels, by its kind: 1 a change that loosens the rules, 2 a
    // recovery. A proposal (3) and a change of control (4) keep the plain
    // sentence, and a wallet's own cancel names no proposal.
    variants: ["weakening", "recovery"],
    says: (body) => {
      const kind = CANCEL_KINDS.get(body.int("kind") ?? 0n);
      return kind === undefined ? null : say(kind, {});
    },
    fields: {
      proposalId: {
        show: "id",
        when: (body) => !isZeroWord(body.word("proposalId") ?? ""),
      },
    },
  },
  RECOVERY_START: {
    group: "money",
    refused: ["MEMBER_UNPROVEN"],
    // opVersion 2: the rules the wallet has once the recovery applies (the
    // members who then control it, each by its whole address, and who may
    // stop a later recovery alone), and who started it. The recovery's
    // own wait is the rules in force's.
    variants: ["members"],
    says: rulesSays({
      member: "transactions.records.RECOVERY_START.solo.member",
      none: "transactions.records.RECOVERY_START.solo.none",
    }),
    fields: {
      members: memberList("transactions.records.RECOVERY_START.fields.members"),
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
    refused: ["LOCK_REFUSED"],
    // Which of the two it signs, by its action.
    variants: ["lock", "unlock"],
    says: (body) => {
      const action = LOCK_ACTIONS.get(body.int("action") ?? 0n);
      return action === undefined ? null : say(action, {});
    },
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
  CHANNEL_OPEN: {
    group: "money",
    refused: [
      "FIELD_RULE",
      "FIELD_BOUND",
      "BAD_EXPIRY",
      "NOT_FOUND",
      "TARGET_INACTIVE",
      "OFFER_NOT_MADE",
      "SERVING_KEY",
      "PAY_KEY_OF_PROVIDER",
    ],
  },
  CHANNEL_CLAIM: {
    group: "money",
    refused: [
      "NOT_FOUND",
      "NOT_AUTHORIZED_FOR_OBJECT",
      "CHANNEL_STATE",
      "VOUCHER_EARLY",
      "OVER_DEPOSIT",
      "BAD_VOUCHER_SIG",
      "NO_CHANGE",
    ],
  },
  CHANNEL_CLOSE_COOP: {
    group: "money",
    refused: [
      "NOT_FOUND",
      "NOT_AUTHORIZED_FOR_OBJECT",
      "CHANNEL_STATE",
      "EXPIRED_AT_EXECUTION",
      "OVER_DEPOSIT",
      "BAD_VOUCHER_SIG",
    ],
  },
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

/** A recovery contact among a wallet's members (policyRules MEMBER_KIND). */
const HELPER_KINDS: ReadonlySet<bigint> = new Set([3n, 4n]);
const ADDRESS = /^0x[0-9a-f]{40}$/;
/** `soloStop` for no one; rules hold at most 16 members. */
const NO_ONE = 255n;
const MAX_MEMBERS = 16n;

/**
 * The member at a place in a body's rules, from 0, in the do screen's
 * words: a wallet or a recovery contact by its whole address, or by its
 * place from 1 where its id holds no address. Null where the body has no
 * member there.
 */
function memberText(
  body: BodyReader,
  index: number,
  ctx: SayContext
): string | null {
  const item = body.list("members")?.[index];
  if (item === undefined) {
    return null;
  }
  const member = bodyReader(item);
  const id = member.account("id");
  if (id === null || !ADDRESS.test(id)) {
    return t(ctx.locale, "transactions.do.member.other", {
      number: index + 1,
    });
  }
  const kind = member.int("kind");
  return t(
    ctx.locale,
    kind !== null && HELPER_KINDS.has(kind)
      ? "transactions.do.member.helper"
      : "transactions.do.member.wallet",
    { wallet: id }
  );
}

/**
 * A body's members, each by its whole address, in a list: "Wallet 0x…,
 * Wallet 0x…, and Recovery contact 0x…". Null for none.
 */
function membersText(body: BodyReader, ctx: SayContext): string | null {
  const count = body.list("members")?.length ?? 0;
  if (count === 0) {
    return null;
  }
  const names = Array.from(
    { length: count },
    (_, index) => memberText(body, index, ctx) ?? ""
  );
  return new Intl.ListFormat(ctx.locale, { type: "conjunction" }).format(names);
}

/** The members of a body's rules, listed, where a count said nothing of who. */
function memberList(label?: Label): FieldWords {
  return {
    show: "count",
    ...(label === undefined ? {} : { label }),
    format: (_value, ctx, body) => membersText(body, ctx),
  };
}

/** A rule set's `soloStop`: a member's place from 0, or no one; else null. */
function soloStopOf(value: unknown): bigint | null {
  const n = wholeOf(value);
  return n !== null && (n === NO_ONE || n < MAX_MEMBERS) ? n : null;
}

/**
 * Who may stop a recovery alone, once in 30 days: a member of these rules,
 * by its whole address from the body's members, or no one (255). A place
 * the body has no member at is named by its number; any other value is
 * hidden.
 */
function soloStop(label: Label): FieldWords {
  return {
    show: "number",
    label,
    format: (value, ctx, body) => {
      const n = soloStopOf(value);
      if (n === null) {
        return null;
      }
      if (n === NO_ONE) {
        return {
          words: "transactions.records.POLICY_SET.fields.soloStop.none",
        };
      }
      return (
        memberText(body, Number(n), ctx) ?? {
          words: "transactions.records.POLICY_SET.fields.soloStop.member",
          values: { number: figureText(ctx.locale, n + 1n) },
        }
      );
    },
    when: (body) => soloStopOf(body.raw("soloStop")) !== null,
  };
}

/**
 * A wallet's own rules in its sentence (POLICY_SET and RECOVERY_START at
 * opVersion 2): every member by its whole address, and who may stop a
 * recovery alone, so what is signed shows before signing. A body with no
 * `soloStop` (opVersion 1, an identity's rules), no members, or a
 * `soloStop` naming no member it has keeps the plain sentence.
 */
function rulesSays(solo: {
  readonly member: MessageKey;
  readonly none: MessageKey;
}): (body: BodyReader, ctx: SayContext) => RecordSay | null {
  return (body, ctx) => {
    const n = soloStopOf(body.raw("soloStop"));
    const members = membersText(body, ctx);
    if (n === null || members === null) {
      return null;
    }
    const stopper = n === NO_ONE ? null : memberText(body, Number(n), ctx);
    if (n !== NO_ONE && stopper === null) {
      return null;
    }
    const who: RecordPart =
      stopper === null
        ? { words: solo.none }
        : { words: solo.member, values: { member: stopper } };
    return say("members", { members, solo: who });
  };
}

/**
 * Whether a shared wallet's rules are the ones the Transactions page
 * makes: each of its payments and each change to its rules needs every
 * member, each rule naming each member in turn, then all of them (one
 * member's rule is that member alone). Rule classes and node operations
 * as policyRules has them: MONEY 1, POLICY 2; MEMBER 1, ALL 2.
 */
function everyMemberApproves(body: BodyReader): boolean {
  const count = body.list("members")?.length ?? 0;
  const nodes = body.list("nodes");
  if (count === 0 || nodes === null) {
    return false;
  }
  const places = Array.from({ length: count }, (_, index) => index);
  const want = [1, 2].flatMap((ruleClass) => [
    ...places.map(
      (index) => `${ruleClass}:1::0x${index.toString(16).padStart(2, "0")}`
    ),
    ...(count > 1 ? [`${ruleClass}:2:${places.join(",")}:0x`] : []),
  ]);
  const have = nodes.map((item) => {
    const node = bodyReader(item);
    const inputs = (node.list("inputs") ?? []).map(String).join(",");
    const arg = node.text("arg")?.toLowerCase() ?? "";
    const ruleClass = node.int("class")?.toString() ?? "";
    const op = node.int("op")?.toString() ?? "";
    return `${ruleClass}:${op}:${inputs}:${arg}`;
  });
  return have.join("|") === want.join("|");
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
