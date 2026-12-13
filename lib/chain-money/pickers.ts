import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import type { MessageKey } from "@/i18n/messages";
import type { DoSayValue } from "@/lib/chain-transactions/do/entry";

import { escrowChoices, type EscrowAction } from "./escrowGuards";
import type {
  EscrowList,
  EscrowRow,
  Sponsorship,
  SponsorshipList,
} from "./reads";
import { endChoices } from "./sponsorGuards";

/**
 * The rows a picker offers: the wallet's escrows an action may apply to,
 * and the sponsorships it can end, each as words with their values. An
 * amount or a time goes in as the value itself, never as text: the screen
 * writes it, an amount exactly and a time in UTC (entry.ts `DoSayValue`).
 *
 * The escrow picker's words are keyed under `escrowFund`, the first row
 * that picks an escrow; the release, send-back and cancel rows share them.
 */

export interface Words {
  readonly key: MessageKey;
  readonly values?: Readonly<Record<string, DoSayValue>>;
}

export interface PickRow {
  readonly id: Hex;
  readonly title: Words;
  readonly lines: readonly Words[];
}

export interface PickList {
  readonly rows: readonly PickRow[];
  /** Said under the list: none to pick, some not shown, or a partial list. */
  readonly notes: readonly Words[];
}

/** $fake6529 in base units. */
const amount = (units: bigint): DoSayValue => ({ kind: "amount", units });

/** A deadline or an end, with its time of day, as the chain keeps time. */
const time = (ms: number): DoSayValue => ({ kind: "time", ms });

/**
 * One of the wallet's escrows, as a picker shows it. The title alone, its
 * amount and deadline, tells it apart from the wallet's others.
 */
function escrowPickRow(row: EscrowRow): PickRow {
  return {
    id: row.escrowId,
    title: {
      key: row.prize
        ? "transactions.do.escrowFund.prize"
        : "transactions.do.escrowFund.held",
      values: { target: amount(row.target), date: time(row.deadline) },
    },
    lines: [
      { key: `transactions.do.escrowFund.status.${row.status}` },
      {
        key: "transactions.do.escrowFund.funded",
        values: { funded: amount(row.funded), target: amount(row.target) },
      },
      ...row.roles.map(
        (role): Words => ({ key: `transactions.do.escrowFund.role.${role}` })
      ),
    ],
  };
}

/**
 * The escrows of the wallet's list that `action` may apply to now, and
 * what to say under them. The escrow's own read decides once one is
 * picked.
 */
export function escrowPickList(
  list: EscrowList,
  action: EscrowAction,
  now: number,
  currency: Hex
): PickList {
  const rows = escrowChoices(list.escrows, action, now, currency).map((row) =>
    escrowPickRow(row)
  );
  const notes: Words[] = [];
  if (rows.length === 0) {
    notes.push({ key: "transactions.do.escrowFund.none" });
  }
  if (list.skipped === 1) {
    notes.push({ key: "transactions.do.escrowFund.skippedOne" });
  } else if (list.skipped > 1) {
    notes.push({
      key: "transactions.do.escrowFund.skippedMany",
      values: { count: list.skipped },
    });
  }
  if (!list.complete) {
    notes.push({ key: "transactions.do.escrowFund.incomplete" });
  }
  return { rows, notes };
}

/**
 * One of the wallet's sponsorships, as a picker shows it. The title alone,
 * what it has left and when it ends, tells it apart from the others.
 */
function sponsorshipPickRow(s: Sponsorship): PickRow {
  const count = s.beneficiaries.length;
  return {
    id: s.allowanceId,
    title: {
      key: "transactions.do.sponsorEnd.left",
      values: {
        left: amount(s.left),
        total: amount(s.totalCap),
        date: time(s.expiresAt),
      },
    },
    lines: [
      count === 1
        ? { key: "transactions.do.sponsorEnd.forOne" }
        : { key: "transactions.do.sponsorEnd.forMany", values: { count } },
    ],
  };
}

/** The sponsorships `wallet` can end, and what to say under them. */
export function sponsorshipPickList(
  list: SponsorshipList,
  wallet: Hex
): PickList {
  const rows = endChoices(list.sponsorships, wallet).map((s) =>
    sponsorshipPickRow(s)
  );
  const notes: Words[] = [];
  if (rows.length === 0) {
    notes.push({ key: "transactions.do.sponsorEnd.none" });
  }
  if (!list.complete) {
    notes.push({ key: "transactions.do.sponsorEnd.incomplete" });
  }
  return { rows, notes };
}
