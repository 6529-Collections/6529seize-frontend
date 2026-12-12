import "@/i18n/namespaces/transactions";

import { amountText, figureText } from "./format";
import type { FieldSpec, OpWords, RecordSay } from "./types";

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
        currency === null ||
        body.word("assetId") !== currency.toLowerCase()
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
  SHARED_CREATE: { group: "money" },
  POLICY_SET: { group: "money" },
  POLICY_CANCEL: { group: "money" },
  RECOVERY_START: { group: "money" },
  WALLET_LOCK: { group: "money" },
  PROPOSAL_CREATE: { group: "money" },
  PROPOSAL_APPROVE: { group: "money" },
  PROPOSAL_EXECUTE: { group: "money" },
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
