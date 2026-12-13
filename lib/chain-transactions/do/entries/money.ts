import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ESCROW_ACTION_OP,
  escrowActions,
  escrowChoices,
  fundOpen,
  type EscrowAction,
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
  type DoBody,
  type DoConfirm,
  type DoContext,
  type DoEntry,
  type DoField,
  type DoPickItem,
  type DoSay,
} from "../entry";

/**
 * The /transactions/do screens of the page's money group (rows.ts), each
 * written with `doEntry` and added here and nowhere else.
 *
 * A held payment's screens pick one of the wallet's held payments, then
 * check the pick against the payment's own read with the chain's rules
 * (lib/chain-money/escrowGuards.ts). Each is signed by the wallet, for the
 * wallet itself or for its identity, as the chain allows for all five:
 * adding to one, and sending one back, for the wallet; paying one out and
 * cancelling one for the identity, since an identity chosen to release a
 * payment acts only through its own wallets.
 *
 * A pick shows each row's title with its other lines under it, and notes
 * under the list: none to pick, some not shown, older ones not listed. A
 * list the page can't read stops the screen, which offers to read it
 * again. The screen reads each payment it offers before the form shows.
 */

/** What a held payment's screen reads before its form shows. */
interface EscrowReads {
  /** The currency in force (GET /v1/ops), lowercase. */
  readonly currency: Hex;
  /** The wallet's held payments, as far back as the list reads. */
  readonly list: EscrowList;
  /** The own read of each payment the screen offers, by its id. */
  readonly facts: ReadonlyMap<Hex, EscrowFacts>;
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

/** The record's words for the refusal the chain would give `op`. */
function refusalSay(op: string, refused: string): DoSay | null {
  const words = refusalKey(op, { name: refused });
  return words === null ? null : { words };
}

/**
 * The wallet's held payments, and the own read of each that `action` may
 * apply to now.
 */
const escrowReads =
  (action: EscrowAction) =>
  async (ctx: DoContext): Promise<EscrowReads> => {
    const [ops, list] = await Promise.all([
      chainGateway.getOps(ctx.signal),
      ctx.wallet === null ? NO_ESCROWS : readEscrowsFor(ctx.wallet, ctx.signal),
    ]);
    if (list === null || list === "unknown") {
      throw unreadList();
    }
    const currency = lower(ops.currencyAsset);
    const offered = escrowChoices(list.escrows, action, Date.now(), currency);
    const read = await Promise.all(
      offered.map(
        async (row) =>
          [row.escrowId, await readEscrow(row.escrowId, ctx.signal)] as const
      )
    );
    const facts = new Map<Hex, EscrowFacts>();
    for (const [id, f] of read) {
      if (f !== null && f !== "unknown") {
        facts.set(lower(id), f);
      }
    }
    return { currency, list, facts };
  };

/** A picker's notes under its list, as the screen takes them. */
const pickNotes = (list: PickList): DoSay[] =>
  list.notes.map((note) => sayOf(note));

/** The wallet's held payments `action` may apply to now. */
const escrowChoiceList = (reads: EscrowReads, action: EscrowAction) =>
  escrowPickList(reads.list, action, Date.now(), reads.currency);

/**
 * The held payments `action` may apply to now, to pick from, and the
 * notes under them: none fits, some can't be shown, older ones may be
 * missing.
 */
const escrowPick = (action: EscrowAction): DoField<EscrowReads> => ({
  kind: "pick",
  items: (reads) => pickItems(escrowChoiceList(reads, action)),
  notes: (reads, ctx) =>
    ctx.wallet === null ? [] : pickNotes(escrowChoiceList(reads, action)),
});

/**
 * The chain's refusal of `action` on the picked payment, from its own
 * read; null when it would pass, or before its read.
 */
const escrowGuard =
  (action: EscrowAction) =>
  (body: DoBody, reads: EscrowReads, ctx: DoContext): DoSay | null => {
    const id = idIn(body, "escrowId");
    const facts = id === null ? undefined : reads.facts.get(id);
    if (facts === undefined || ctx.wallet === null) {
      return null;
    }
    const who = { wallet: ctx.wallet, identity: ctx.identity?.id ?? null };
    const now = Date.now();
    const verdict: EscrowOpen =
      action === "fund"
        ? fundOpen(facts, who, now, reads.currency, { amount: amountIn(body) })
        : escrowActions(facts, who, now, reads.currency)[action];
    return verdict.ok
      ? null
      : refusalSay(ESCROW_ACTION_OP[action], verdict.refused);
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
  actor: DoEntry["actor"],
  more: {
    readonly fields?: Readonly<Record<string, DoField<EscrowReads>>>;
    readonly confirm?: DoConfirm<EscrowReads>;
  } = {}
): DoEntry {
  return doEntry<EscrowReads>({
    op: ESCROW_ACTION_OP[action],
    row: ESCROW_ACTION_ROW[action],
    slug,
    actor,
    reads: escrowReads(action),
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
  escrowEntry("fund", "add-to-held-payment", "wallet", {
    fields: { amount: { kind: "amount", min: 1n } },
  }),
  escrowEntry("release", "pay-out-held-payment", "identity", {
    confirm: { kind: "tick", words: "transactions.do.escrowRelease.confirm" },
  }),
  escrowEntry("refund", "send-held-payment-back", "wallet"),
  escrowEntry("cancel", "cancel-held-payment", "identity", {
    confirm: { kind: "tick", words: "transactions.do.escrowCancel.confirm" },
  }),
  endSponsorship,
];
