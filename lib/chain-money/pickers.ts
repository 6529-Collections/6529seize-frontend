import type { Hex } from "viem";

import { formatDecimalString, formatUtcDateTime } from "@/i18n/format";
import "@/i18n/namespaces/transactions";
import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";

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
 * and the sponsorships it can end, each as words with their values. Every
 * amount is exact, all 18 places where it has them, never rounded.
 *
 * The escrow picker's words are keyed under `escrowFund`, the first row
 * that picks an escrow; the release, send-back and cancel rows share them.
 */

export interface Words {
  readonly key: MessageKey;
  readonly values?: Readonly<Record<string, string>>;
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

const DECIMALS = 18;
const UNIT = 10n ** BigInt(DECIMALS);

/** $fake6529 in base units, exactly: "1,234.000000000000000001", "0.5". */
export function exactAmount(locale: SupportedLocale, units: bigint): string {
  const whole = units / UNIT;
  const fraction = (units % UNIT)
    .toString()
    .padStart(DECIMALS, "0")
    .replace(/0+$/, "");
  return formatDecimalString(
    locale,
    fraction === "" ? whole.toString() : `${whole.toString()}.${fraction}`
  );
}

/** A deadline or an end to the minute, in UTC, as the chain keeps time. */
const dateOf = (locale: SupportedLocale, ms: number): string =>
  formatUtcDateTime(locale, ms);

/**
 * One of the wallet's escrows, as a picker shows it. The title alone, its
 * amount and deadline, tells it apart from the wallet's others.
 */
function escrowPickRow(row: EscrowRow, locale: SupportedLocale): PickRow {
  return {
    id: row.escrowId,
    title: {
      key: row.prize
        ? "transactions.do.escrowFund.prize"
        : "transactions.do.escrowFund.held",
      values: {
        target: exactAmount(locale, row.target),
        date: dateOf(locale, row.deadline),
      },
    },
    lines: [
      { key: `transactions.do.escrowFund.status.${row.status}` },
      {
        key: "transactions.do.escrowFund.funded",
        values: {
          funded: exactAmount(locale, row.funded),
          target: exactAmount(locale, row.target),
        },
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
  currency: Hex,
  locale: SupportedLocale
): PickList {
  const rows = escrowChoices(list.escrows, action, now, currency).map((row) =>
    escrowPickRow(row, locale)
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
      values: { count: String(list.skipped) },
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
function sponsorshipPickRow(s: Sponsorship, locale: SupportedLocale): PickRow {
  const count = s.beneficiaries.length;
  return {
    id: s.allowanceId,
    title: {
      key: "transactions.do.sponsorEnd.left",
      values: {
        left: exactAmount(locale, s.left),
        total: exactAmount(locale, s.totalCap),
        date: dateOf(locale, s.expiresAt),
      },
    },
    lines: [
      count === 1
        ? { key: "transactions.do.sponsorEnd.forOne" }
        : {
            key: "transactions.do.sponsorEnd.forMany",
            values: { count: String(count) },
          },
    ],
  };
}

/** The sponsorships `wallet` can end, and what to say under them. */
export function sponsorshipPickList(
  list: SponsorshipList,
  wallet: Hex,
  locale: SupportedLocale
): PickList {
  const rows = endChoices(list.sponsorships, wallet).map((s) =>
    sponsorshipPickRow(s, locale)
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
