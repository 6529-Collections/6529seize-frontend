"use client";

import type { Hex } from "viem";

import {
  CHAIN_LABEL_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { amountText, msText } from "@/lib/chain-transactions/records/format";
import { shortAddress } from "@/lib/chain-transactions/wallet/members";
import { proposalClosedAt } from "@/lib/chain-transactions/wallet/proposals";
import type { ProposalRow } from "@/lib/chain-transactions/wallet/shared";

const ADDRESS_LENGTH = 42;

/** A recipient: a wallet by its address, or an identity or shared wallet by its id. */
const whoText = (to: string): string =>
  to.length === ADDRESS_LENGTH ? shortAddress(to) : shortHex(to);

/** What the proposal does, in a few words: a payment says how much, to whom. */
function whatText(
  locale: SupportedLocale,
  row: ProposalRow,
  currencyAsset: Hex
): string {
  const { kind } = row.pair;
  const payment = row.payment;
  if (kind !== "payment" || payment === null) {
    return t(locale, `transactions.do.approve.pick.kind.${kind}` as MessageKey);
  }
  const currency = payment.assetId === currencyAsset.toLowerCase();
  const amount = amountText(locale, payment.amount);
  if (payment.to === null) {
    return currency
      ? t(locale, "transactions.do.approve.pick.pay.amount", { amount })
      : t(locale, "transactions.do.approve.pick.kind.payment");
  }
  const to = whoText(payment.to);
  return currency
    ? t(locale, "transactions.do.approve.pick.pay.amountTo", { amount, to })
    : t(locale, "transactions.do.approve.pick.pay.assetTo", { to });
}

/** How many members approved it. */
function approvalsText(locale: SupportedLocale, count: number): string {
  if (count === 0) {
    return t(locale, "transactions.do.approve.pick.approvals.none");
  }
  if (count === 1) {
    return t(locale, "transactions.do.approve.pick.approvals.one");
  }
  return t(locale, "transactions.do.approve.pick.approvals", { count });
}

/** A row's border and background: picked, open, or closed. */
function rowTone(checked: boolean, open: boolean): string {
  if (checked) {
    return "tw-border-primary-400/60 tw-bg-primary-500/10";
  }
  if (open) {
    return "tw-cursor-pointer tw-border-white/[0.07] tw-bg-iron-950/40 hover:tw-border-white/20";
  }
  return "tw-border-white/[0.05] tw-bg-transparent";
}

/** Who proposed it, how many approved, and whether and how long it's open. */
function detailTexts(
  locale: SupportedLocale,
  row: ProposalRow,
  nowMs: number
): string[] {
  const parts: string[] = [];
  if (row.creator !== null) {
    parts.push(
      t(locale, "transactions.do.approve.pick.by", {
        wallet: shortAddress(row.creator),
      })
    );
  }
  parts.push(approvalsText(locale, row.memberApprovals));
  const closed = proposalClosedAt(row, nowMs);
  if (closed !== null) {
    parts.push(
      t(locale, `transactions.do.approve.pick.closed.${closed}` as MessageKey, {
        time: msText(locale, BigInt(row.expiresMs)),
      })
    );
  } else if (row.queuedMs > 0) {
    parts.push(
      t(locale, "transactions.do.approve.pick.waiting", {
        time: msText(locale, BigInt(row.queuedMs)),
      })
    );
  } else {
    parts.push(
      t(locale, "transactions.do.approve.pick.ends", {
        time: msText(locale, BigInt(row.expiresMs)),
      })
    );
  }
  return parts;
}

/**
 * Picks one of a shared wallet's proposals, to answer it or carry it out.
 * Each row says what the proposal does, who proposed it, how many members
 * approved, and until when it's open. A proposal that takes no more
 * answers shows why, and can't be picked.
 */
export default function ProposalPicker({
  locale,
  name,
  proposals,
  value,
  onChange,
  currencyAsset,
  nowMs,
  describedBy,
}: {
  readonly locale: SupportedLocale;
  /** The radio group's name, unique on the page. */
  readonly name: string;
  readonly proposals: readonly ProposalRow[];
  /** The picked proposal's id, or null. */
  readonly value: string | null;
  readonly onChange: (row: ProposalRow) => void;
  readonly currencyAsset: Hex;
  readonly nowMs: number;
  readonly describedBy?: string | undefined;
}) {
  const picked = value?.toLowerCase() ?? null;
  return (
    <fieldset
      className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
      aria-describedby={describedBy}
    >
      <legend className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.do.approve.pick.label")}
      </legend>
      {proposals.length === 0 ? (
        <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "transactions.do.approve.pick.empty")}
        </p>
      ) : (
        <ul className="tw-m-0 tw-mt-1 tw-grid tw-list-none tw-gap-2 tw-p-0">
          {proposals.map((row) => {
            const id = row.proposalId;
            const open = proposalClosedAt(row, nowMs) === null;
            const checked = open && picked === id;
            const tone = rowTone(checked, open);
            return (
              <li key={id}>
                <label
                  className={`tw-flex tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-p-3 ${tone}`}
                >
                  <input
                    type="radio"
                    name={name}
                    value={id}
                    checked={checked}
                    disabled={!open}
                    onChange={() => {
                      if (open) {
                        onChange(row);
                      }
                    }}
                    className="tw-mt-1.5 tw-shrink-0"
                  />
                  <span className="tw-min-w-0">
                    <span className="tw-block tw-break-words tw-text-sm tw-font-medium tw-text-iron-100">
                      {whatText(locale, row, currencyAsset)}
                    </span>
                    <span className="tw-block tw-break-words tw-text-sm tw-leading-6 tw-text-iron-400">
                      {detailTexts(locale, row, nowMs).join(" · ")}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
