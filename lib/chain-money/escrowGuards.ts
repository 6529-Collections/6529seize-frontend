import type { Hex } from "viem";

import { MONEY_BOUNDS } from "./createChecks";
import { fits, type Funds } from "./funds";
import type { MoneyOpName } from "./ops";
import { isEnded, type EscrowFacts, type EscrowRow } from "./reads";

/**
 * What a wallet may do to an escrow now, from the escrow's own read: the
 * chain's checks for ESCROW_FUND, ESCROW_RELEASE, ESCROW_REFUND and
 * ESCROW_CANCEL, in the order the 6529 validator's handlers run them
 * (chain-exec `handlers/escrow.rs`, release 0.31.12), so the first one that
 * fails names the refusal the chain would give. A screen offers only the
 * actions that pass, and says why for the others in the records' words.
 *
 * The time is the page's clock: a block may take the transaction a little
 * later, so a deadline a few seconds away can still pass first, and the
 * chain then refuses it with the same words.
 */

export type EscrowAction = "fund" | "release" | "refund" | "cancel";

export const ESCROW_ACTIONS: readonly EscrowAction[] = [
  "fund",
  "release",
  "refund",
  "cancel",
];

/** Each action's operation, whose record words name its refusals. */
export const ESCROW_ACTION_OP = {
  fund: "ESCROW_FUND",
  release: "ESCROW_RELEASE",
  refund: "ESCROW_REFUND",
  cancel: "ESCROW_CANCEL",
} as const satisfies Readonly<Record<EscrowAction, MoneyOpName>>;

/** The chain's names for the refusals these checks can see coming. */
export type EscrowRefusal =
  | "FIELD_BOUND"
  | "ESCROW_ASSET_RETIRED"
  | "ESCROW_TERMINAL"
  | "ESCROW_NOT_FUNDED"
  | "ESCROW_NOT_DUE"
  | "ESCROW_CONDITION_UNMET"
  | "ESCROW_PAST_DEADLINE"
  | "OVERBOOKED"
  | "NOT_AUTHORIZED_FOR_OBJECT"
  | "INSUFFICIENT_BALANCE";

export type EscrowOpen =
  | {
      readonly ok: true;
      /**
       * The identity to sign for: an identity that controls the escrow
       * signs through one of its wallets. Null for the wallet on its own.
       */
      readonly principal: Hex | null;
    }
  | { readonly ok: false; readonly refused: EscrowRefusal };

/** Who asks: the connected wallet, and the identity it is in, if any. */
export interface EscrowAsker {
  readonly wallet: Hex;
  readonly identity: Hex | null;
}

const same = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

const open = (principal: Hex | null = null): EscrowOpen => ({
  ok: true,
  principal,
});
const no = (refused: EscrowRefusal): EscrowOpen => ({ ok: false, refused });

/**
 * Whether `who` controls held payment `e`, and as whom it signs: a wallet
 * controller's own wallet on its own, or a wallet of the controlling
 * identity, for that identity. Null when it doesn't, or for a prize.
 */
function controlOf(
  e: EscrowFacts,
  who: EscrowAsker
): { readonly principal: Hex | null } | null {
  const c = e.controller;
  if (c === null) {
    return null;
  }
  if (c.kind === "wallet") {
    return same(c.account, who.wallet) ? { principal: null } : null;
  }
  return who.identity !== null && same(c.account, who.identity)
    ? { principal: who.identity }
    : null;
}

/** The amount typed for ESCROW_FUND, and the wallet's funds once read. */
interface FundAmount {
  /** Null or left out while none is typed. */
  readonly amount?: bigint | null;
  /** Null or left out while unread. */
  readonly funds?: Funds | null;
}

/**
 * ESCROW_FUND by `who` of `amount`: an amount from 1 to the supply cap
 * (the chain's step 6, before any handler runs); then only the funder,
 * before the deadline, and no more than the escrow still needs; with
 * `funds` read, no more than the wallet holds once the fee is taken. A
 * funded escrow (its status active) takes no more, so any amount is more
 * than it needs. With no amount typed yet, whether the funder may add to
 * it at all.
 */
export function fundOpen(
  e: EscrowFacts,
  who: EscrowAsker,
  now: number,
  currency: Hex,
  { amount = null, funds = null }: FundAmount = {}
): EscrowOpen {
  if (amount !== null && (amount < 1n || amount > MONEY_BOUNDS.maxAmount)) {
    return no("FIELD_BOUND");
  }
  if (!same(e.assetId, currency)) {
    return no("ESCROW_ASSET_RETIRED");
  }
  if (!same(e.funder, who.wallet)) {
    return no("NOT_AUTHORIZED_FOR_OBJECT");
  }
  if (isEnded(e.status)) {
    return no("ESCROW_TERMINAL");
  }
  if (now >= e.deadline) {
    return no("ESCROW_PAST_DEADLINE");
  }
  if (
    e.status !== "funding" ||
    e.funded >= e.target ||
    e.funded + (amount ?? 0n) > e.target
  ) {
    return no("OVERBOOKED");
  }
  if (amount !== null && funds !== null && !fits(amount, funds)) {
    return no("INSUFFICIENT_BALANCE");
  }
  return open();
}

/**
 * ESCROW_RELEASE: once fully funded. A held payment by its controller
 * before the deadline; a prize by anyone, once its result is counted with
 * winners, after the deadline too.
 */
function releaseOpen(
  e: EscrowFacts,
  who: EscrowAsker,
  now: number,
  currency: Hex
): EscrowOpen {
  if (!same(e.assetId, currency)) {
    return no("ESCROW_ASSET_RETIRED");
  }
  if (isEnded(e.status)) {
    return no("ESCROW_TERMINAL");
  }
  if (e.status !== "active") {
    return no("ESCROW_NOT_FUNDED");
  }
  if (e.prize) {
    return e.result === "decided" ? open() : no("ESCROW_CONDITION_UNMET");
  }
  const control = controlOf(e, who);
  if (control === null) {
    return no("NOT_AUTHORIZED_FOR_OBJECT");
  }
  if (now >= e.deadline) {
    return no("ESCROW_PAST_DEADLINE");
  }
  return open(control.principal);
}

/**
 * ESCROW_REFUND, by anyone: a held payment at or after its deadline; a
 * prize at once when its result was skipped or never comes, else at or
 * after the deadline unless it is fully funded, which its release or the
 * chain's own end pays out.
 */
function refundOpen(e: EscrowFacts, now: number, currency: Hex): EscrowOpen {
  if (!same(e.assetId, currency)) {
    return no("ESCROW_ASSET_RETIRED");
  }
  if (isEnded(e.status)) {
    return no("ESCROW_TERMINAL");
  }
  const past = now >= e.deadline;
  let due = past;
  if (e.prize) {
    if (e.result === "not_decided" || e.result === "never") {
      due = true;
    } else if (e.status === "active") {
      due = false;
    }
  }
  return due ? open() : no("ESCROW_NOT_DUE");
}

/**
 * ESCROW_CANCEL, before the deadline: the funder while it is being funded;
 * once funded, a held payment's controller. Nobody cancels a funded prize.
 */
function cancelOpen(
  e: EscrowFacts,
  who: EscrowAsker,
  now: number,
  currency: Hex
): EscrowOpen {
  if (!same(e.assetId, currency)) {
    return no("ESCROW_ASSET_RETIRED");
  }
  if (isEnded(e.status)) {
    return no("ESCROW_TERMINAL");
  }
  let principal: Hex | null = null;
  if (e.status === "funding") {
    if (!same(e.funder, who.wallet)) {
      return no("NOT_AUTHORIZED_FOR_OBJECT");
    }
  } else {
    const control = e.prize ? null : controlOf(e, who);
    if (control === null) {
      return no("NOT_AUTHORIZED_FOR_OBJECT");
    }
    principal = control.principal;
  }
  if (now >= e.deadline) {
    return no("ESCROW_PAST_DEADLINE");
  }
  return open(principal);
}

/** Every action on `e` for `who` at `now`, each open or refused. */
export function escrowActions(
  e: EscrowFacts,
  who: EscrowAsker,
  now: number,
  currency: Hex
): Readonly<Record<EscrowAction, EscrowOpen>> {
  return {
    fund: fundOpen(e, who, now, currency),
    release: releaseOpen(e, who, now, currency),
    refund: refundOpen(e, now, currency),
    cancel: cancelOpen(e, who, now, currency),
  };
}

/** The actions open on `e` for `who` now, in their usual order. */
export function offeredActions(
  e: EscrowFacts,
  who: EscrowAsker,
  now: number,
  currency: Hex
): EscrowAction[] {
  const all = escrowActions(e, who, now, currency);
  return ESCROW_ACTIONS.filter((action) => all[action].ok);
}

/**
 * Whether a row of the wallet's list may allow `action`, from what the
 * list says: its status, deadline, kind and the wallet's parts in it. It
 * never leaves out one the escrow's own read would allow, so a picker
 * lists these and the escrow's read decides once one is picked (a prize's
 * result, and which identity signs, are only in that read).
 */
export function rowMayOffer(
  row: EscrowRow,
  action: EscrowAction,
  now: number,
  currency: Hex
): boolean {
  if (isEnded(row.status) || !same(row.assetId, currency)) {
    return false;
  }
  const before = now < row.deadline;
  const is = (role: EscrowRow["roles"][number]) => row.roles.includes(role);
  switch (action) {
    case "fund":
      return is("funder") && before && row.status === "funding";
    case "release":
      return (
        row.status === "active" && (row.prize || (is("controller") && before))
      );
    case "refund":
      return row.prize || !before;
    case "cancel":
      return (
        before &&
        ((row.status === "funding" && is("funder")) ||
          (row.status === "active" && !row.prize && is("controller")))
      );
  }
}

/** The rows of the wallet's list a picker for `action` offers, as listed. */
export function escrowChoices(
  rows: readonly EscrowRow[],
  action: EscrowAction,
  now: number,
  currency: Hex
): EscrowRow[] {
  return rows.filter((row) => rowMayOffer(row, action, now, currency));
}
