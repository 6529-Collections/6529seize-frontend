import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ESCROW_ACTION_OP,
  escrowActions,
  fundOpen,
  type EscrowAction,
  type EscrowAsker,
  type EscrowOpen,
} from "@/lib/chain-money/escrowGuards";
import {
  escrowPickList,
  sponsorshipPickList,
  type PickList,
  type Words,
} from "@/lib/chain-money/pickers";
import {
  readEscrow,
  readEscrowsFor,
  readSponsorships,
  type EscrowFacts,
  type EscrowList,
  type SponsorshipList,
} from "@/lib/chain-money/reads";
import { revokeRefusal } from "@/lib/chain-money/sponsorGuards";

import { refusalKey } from "../../records";
import {
  doEntry,
  type DoActor,
  type DoBody,
  type DoConfirm,
  type DoContext,
  type DoEntry,
  type DoField,
  type DoFound,
  type DoPickItem,
  type DoSay,
} from "../entry";

/**
 * The /transactions/do screens of the page's money group (rows.ts), each
 * written with `doEntry` and added here and nowhere else.
 *
 * A held payment's screens pick one of the wallet's held payments, read
 * the one picked on its own, and check it with the chain's rules
 * (lib/chain-money/escrowGuards.ts). Each acts for whom the chain has it
 * act: the identity that controls a funded payment, to pay it out or
 * cancel it; else the wallet itself, to add to one, send one back, pay out
 * or cancel one a wallet controls, cancel one it is still funding, or pay
 * out a prize, which anyone may.
 *
 * A pick shows each row's title with its other lines under it, and notes
 * under the list: none to pick, some not shown, older ones not listed. A
 * list, or a picked payment, the page can't read stops the screen, which
 * offers to read it again.
 */

/** What a held payment's screen reads before its form shows. */
interface EscrowReads {
  /** The currency in force (GET /v1/ops), lowercase. */
  readonly currency: Hex;
  /** The wallet's held payments, as far back as the list reads. */
  readonly list: EscrowList;
}

/** A list before a wallet is connected: nothing in it, and nothing to say. */
const NO_ESCROWS: EscrowList = {
  identity: null,
  escrows: [],
  skipped: 0,
  complete: true,
};

const NO_SPONSORSHIPS: SponsorshipList = { sponsorships: [], complete: true };

/**
 * A wallet's list the page can't read, or the node doesn't serve, is
 * never shown as an empty one: the screen's reads fail, and the screen
 * says it couldn't read them and offers to try again.
 */
const unreadList = (): Error =>
  new Error("The wallet's list couldn't be read.");

const lower = (value: string): Hex => value.toLowerCase() as Hex;

/** A body field holding an id, lowercase; null when it holds none. */
const idIn = (body: DoBody, field: string): Hex | null => {
  const value = body[field];
  return typeof value === "string" ? lower(value) : null;
};

/** The amount typed, in base units; null until one is. */
const amountIn = (body: DoBody): bigint | null => {
  const value = body["amount"];
  if (typeof value === "bigint") {
    return value;
  }
  return typeof value === "string" && /^\d{1,39}$/.test(value)
    ? BigInt(value)
    : null;
};

/** A picker's words as the screen takes them. */
const sayOf = (words: Words): DoSay => ({
  words: words.key,
  ...(words.values === undefined ? {} : { values: words.values }),
});

/**
 * A picker's rows as the pick field's items, each said by its title, with
 * its other lines under it (its state, what is in it, the wallet's parts in
 * it), and told apart by its id, which no two of a list share.
 */
const pickItems = (list: PickList): DoPickItem[] =>
  list.rows.map((row) => ({
    key: lower(row.id),
    value: row.id,
    say: sayOf(row.title),
    lines: row.lines.map((line) => sayOf(line)),
  }));

/** A picker's notes under its list, as the screen takes them. */
const pickNotes = (list: PickList): DoSay[] =>
  list.notes.map((note) => sayOf(note));

/** The record's words for the refusal the chain would give `op`. */
function refusalSay(op: string, refused: string): DoSay | null {
  const words = refusalKey(op, { name: refused });
  return words === null ? null : { words };
}

/** Who asks: the connected wallet, and the identity it is in, if any. */
const askerOf = (wallet: Hex, ctx: DoContext): EscrowAsker => ({
  wallet,
  identity: ctx.identity?.id ?? null,
});

/** The currency, and the wallet's held payments. */
async function escrowReads(ctx: DoContext): Promise<EscrowReads> {
  const [ops, list] = await Promise.all([
    chainGateway.getOps(ctx.signal),
    ctx.wallet === null ? NO_ESCROWS : readEscrowsFor(ctx.wallet, ctx.signal),
  ]);
  if (list === null || list === "unknown") {
    throw unreadList();
  }
  return { currency: lower(ops.currencyAsset), list };
}

/** The wallet's held payments `action` may apply to now. */
const escrowChoiceList = (reads: EscrowReads, action: EscrowAction) =>
  escrowPickList(reads.list, action, Date.now(), reads.currency);

/**
 * The picked payment's own read, run once it is picked: its facts, or
 * null once it is gone. An answer the page can't read, or another
 * payment's, fails the read, and the screen offers to read it again.
 */
async function readPicked(
  value: unknown,
  ctx: DoContext
): Promise<EscrowFacts | null> {
  if (typeof value !== "string") {
    throw new TypeError("No held payment is picked.");
  }
  const facts = await readEscrow(lower(value), ctx.signal);
  if (facts === "unknown") {
    throw new Error("The held payment couldn't be read.");
  }
  return facts;
}

/**
 * The held payments `action` may apply to now, to pick from, the notes
 * under them (none fits, some can't be shown, older ones may be missing),
 * and the read of the one picked.
 */
const escrowPick = (action: EscrowAction): DoField<EscrowReads> => ({
  kind: "pick",
  items: (reads) => pickItems(escrowChoiceList(reads, action)),
  notes: (reads, ctx) =>
    ctx.wallet === null ? [] : pickNotes(escrowChoiceList(reads, action)),
  read: readPicked,
});

/** Whether the pick's read found a payment's facts. */
const isFacts = (value: unknown): value is EscrowFacts =>
  typeof value === "object" &&
  value !== null &&
  "escrowId" in value &&
  typeof value.escrowId === "string";

/**
 * The picked payment's own read, as the pick's read found it; null before
 * a pick, once the payment is gone, or for another payment's facts.
 */
function pickedFacts(body: DoBody, found: DoFound): EscrowFacts | null {
  const id = idIn(body, "escrowId");
  const facts = found["escrowId"];
  return id !== null && isFacts(facts) && lower(facts.escrowId) === id
    ? facts
    : null;
}

/**
 * The chain's verdict on `action` by `who` on the picked payment, the
 * amount (and the wallet's funds) checked for adding to it.
 */
function escrowVerdict(
  action: EscrowAction,
  facts: EscrowFacts,
  who: EscrowAsker,
  currency: Hex,
  fund: Parameters<typeof fundOpen>[4] = {}
): EscrowOpen {
  const now = Date.now();
  return action === "fund"
    ? fundOpen(facts, who, now, currency, fund)
    : escrowActions(facts, who, now, currency)[action];
}

/**
 * The chain's refusal of `action` on the picked payment, from its own
 * read; null when it would pass, or before a pick. A payment its read
 * found gone is refused as the chain refuses it.
 */
const escrowGuard =
  (action: EscrowAction) =>
  (
    body: DoBody,
    reads: EscrowReads,
    ctx: DoContext,
    found: DoFound
  ): DoSay | null => {
    if (idIn(body, "escrowId") === null || ctx.wallet === null) {
      return null;
    }
    const op = ESCROW_ACTION_OP[action];
    const facts = pickedFacts(body, found);
    if (facts === null) {
      return refusalSay(op, "NOT_FOUND");
    }
    const verdict = escrowVerdict(
      action,
      facts,
      askerOf(ctx.wallet, ctx),
      reads.currency,
      { amount: amountIn(body) }
    );
    return verdict.ok ? null : refusalSay(op, verdict.refused);
  };

/**
 * Whom `action` acts for: the identity where the chain has the picked
 * payment's controlling identity sign through one of its wallets; else
 * the wallet itself, and before a pick.
 */
const escrowActor =
  (action: EscrowAction) =>
  (
    body: DoBody,
    reads: EscrowReads,
    ctx: DoContext,
    found: DoFound
  ): DoActor => {
    const facts = pickedFacts(body, found);
    if (facts === null || ctx.wallet === null) {
      return "wallet";
    }
    const verdict = escrowVerdict(
      action,
      facts,
      askerOf(ctx.wallet, ctx),
      reads.currency
    );
    return verdict.ok && verdict.principal !== null ? "identity" : "wallet";
  };

/** Each action's row in rows.ts, whose screen it is. */
const ESCROW_ACTION_ROW = {
  fund: "escrowFund",
  release: "escrowRelease",
  refund: "escrowRefund",
  cancel: "escrowCancel",
} as const satisfies Readonly<Record<EscrowAction, string>>;

/** A screen for `action` on one of the wallet's held payments. */
function escrowEntry(
  action: EscrowAction,
  slug: string,
  more: {
    readonly fields?: Readonly<Record<string, DoField<EscrowReads>>>;
    readonly confirm?: DoConfirm<EscrowReads>;
  } = {}
): DoEntry {
  return doEntry<EscrowReads>({
    op: ESCROW_ACTION_OP[action],
    row: ESCROW_ACTION_ROW[action],
    slug,
    actor: escrowActor(action),
    reads: escrowReads,
    fields: { escrowId: escrowPick(action), ...more.fields },
    guard: escrowGuard(action),
    ...(more.confirm === undefined ? {} : { confirm: more.confirm }),
  });
}

/** Ending one of the sponsorships the wallet set. */
const endSponsorship = doEntry<SponsorshipList>({
  op: "FEE_SPONSOR_REVOKE",
  row: "sponsorEnd",
  slug: "end-sponsorship",
  actor: "wallet",
  reads: async (ctx) => {
    if (ctx.wallet === null) {
      return NO_SPONSORSHIPS;
    }
    const list = await readSponsorships(ctx.wallet, ctx.signal);
    if (list === null || list === "unknown") {
      throw unreadList();
    }
    return list;
  },
  fields: {
    allowanceId: {
      kind: "pick",
      items: (list, ctx) =>
        ctx.wallet === null
          ? []
          : pickItems(sponsorshipPickList(list, ctx.wallet)),
      notes: (list, ctx) =>
        ctx.wallet === null
          ? []
          : pickNotes(sponsorshipPickList(list, ctx.wallet)),
    },
  },
  guard: (body, list, ctx) => {
    const id = idIn(body, "allowanceId");
    const picked = list.sponsorships.find((s) => s.allowanceId === id);
    const refused =
      picked === undefined || ctx.wallet === null
        ? null
        : revokeRefusal(picked, ctx.wallet);
    return refused === null ? null : refusalSay("FEE_SPONSOR_REVOKE", refused);
  },
});

export const MONEY_ENTRIES: readonly DoEntry[] = [
  escrowEntry("fund", "add-to-held-payment", {
    fields: { amount: { kind: "amount", min: 1n } },
  }),
  escrowEntry("release", "pay-out-held-payment", {
    confirm: { kind: "tick", words: "transactions.do.escrowRelease.confirm" },
  }),
  escrowEntry("refund", "send-held-payment-back"),
  escrowEntry("cancel", "cancel-held-payment", {
    confirm: { kind: "tick", words: "transactions.do.escrowCancel.confirm" },
  }),
  endSponsorship,
];
