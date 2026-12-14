import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import {
  chainGateway,
  type ChainTypedData,
} from "@/lib/chain-identity/gateway";
import { readWalletBalance } from "@/lib/chain-identity/state";
import { MONEY_BOUNDS_RULE_VERSION } from "@/lib/chain-money/createChecks";
import {
  ESCROW_ACTION_OP,
  escrowActions,
  fundOpen,
  type EscrowAction,
  type EscrowAsker,
  type EscrowOpen,
} from "@/lib/chain-money/escrowGuards";
import type { Funds } from "@/lib/chain-money/funds";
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
  type Sponsorship,
  type SponsorshipList,
} from "@/lib/chain-money/reads";
import { revokeRefusal } from "@/lib/chain-money/sponsorGuards";

import { readCovers, type Cover } from "../../reads";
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
  type DoSayValue,
  type DoSignContext,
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
 *
 * Adding to a held payment takes the amount from the wallet's own balance
 * after the chain has taken the fee, so the screen holds the amount to
 * what the wallet holds as it is typed, and at Sign to what it holds once
 * the fee the page showed is taken, as Send does. It checks the amount
 * with the money bounds (createChecks.ts), so it offers nothing to add to
 * under a rule version later than those were checked against.
 */

/** What a held payment's screen reads before its form shows. */
interface EscrowReads {
  /** The currency in force (GET /v1/ops), lowercase. */
  readonly currency: Hex;
  /** The rule version at the head's next slot (GET /v1/ops). */
  readonly ruleVersion: number;
  /** The wallet's held payments, as far back as the list reads. */
  readonly list: EscrowList;
  /**
   * For adding to one: what the wallet holds, and what may pay its fee.
   * Null for the other actions, and before a wallet is connected.
   */
  readonly funds: FundReads | null;
}

/** What adding to a held payment is paid from. */
interface FundReads {
  /** The wallet's own balance of the currency. */
  readonly balance: bigint;
  /** The sponsorships that cover the wallet; null when unread. */
  readonly covers: readonly Cover[] | null;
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

/**
 * The currency and the wallet's held payments; for adding to one, the
 * wallet's balance and the sponsorships that cover it too.
 */
const escrowReads =
  (action: EscrowAction) =>
  async (ctx: DoContext): Promise<EscrowReads> => {
    const wallet = ctx.wallet;
    const [ops, list, covers] = await Promise.all([
      chainGateway.getOps(ctx.signal),
      wallet === null ? NO_ESCROWS : readEscrowsFor(wallet, ctx.signal),
      action === "fund" && wallet !== null
        ? readCovers(wallet, ctx.signal)
        : null,
    ]);
    if (list === null || list === "unknown") {
      throw unreadList();
    }
    const currency = lower(ops.currencyAsset);
    const funds =
      action === "fund" && wallet !== null
        ? {
            balance: await readWalletBalance(wallet, currency, ctx.signal),
            covers,
          }
        : null;
    return { currency, ruleVersion: ops.ruleVersion, list, funds };
  };

/** Words for a rule version the money bounds weren't checked against. */
const NEWER_RULES: DoSay = { words: "transactions.do.escrowFund.newRules" };

/**
 * Whether the chain's rules may have moved past the money bounds that
 * adding to a held payment is checked with.
 */
const pastBounds = (action: EscrowAction, reads: EscrowReads): boolean =>
  action === "fund" && reads.ruleVersion > MONEY_BOUNDS_RULE_VERSION;

/**
 * The wallet's held payments `action` may apply to now; none to add to
 * past the money bounds' rule version, and a note that says why.
 */
const escrowChoiceList = (
  reads: EscrowReads,
  action: EscrowAction
): PickList =>
  pastBounds(action, reads)
    ? { rows: [], notes: [{ key: NEWER_RULES.words }] }
    : escrowPickList(reads.list, action, Date.now(), reads.currency);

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
    if (pastBounds(action, reads)) {
      return NEWER_RULES;
    }
    const op = ESCROW_ACTION_OP[action];
    const facts = pickedFacts(body, found);
    if (facts === null) {
      return refusalSay(op, "NOT_FOUND");
    }
    // Before a draft, the fee isn't known: the amount against the balance.
    const funds: Funds | null =
      reads.funds === null ? null : { balance: reads.funds.balance, fee: 0n };
    const verdict = escrowVerdict(
      action,
      facts,
      askerOf(ctx.wallet, ctx),
      reads.currency,
      { amount: amountIn(body), funds }
    );
    return verdict.ok ? null : refusalSay(op, verdict.refused);
  };

/**
 * What of the fee may fall on the wallet: all of the fee limit, unless the
 * draft's header names, in fee mode 1, a sponsorship that covers the
 * wallet and pays even for a failed transaction (Send's fee share, send.ts
 * `checkAmount`).
 */
function walletFee(
  typedData: ChainTypedData,
  covers: readonly Cover[] | null,
  mostFee: bigint
): bigint {
  const header: unknown = typedData.message["header"];
  if (typeof header !== "object" || header === null) {
    return mostFee;
  }
  const mode = "feeMode" in header ? header.feeMode : null;
  const ref =
    "sponsorRef" in header && typeof header.sponsorRef === "string"
      ? header.sponsorRef.toLowerCase()
      : null;
  const cover = covers?.find((c) => c.allowanceId === ref);
  return (mode === 1 || mode === "1") && cover?.paysFailures === true
    ? 0n
    : mostFee;
}

/**
 * At Sign, adding to a held payment: the amount against what the wallet
 * holds once the fee the page showed is taken, as the chain takes the fee
 * first. Nothing is signed while the fee limit, the amount, the picked
 * payment or the balance isn't known.
 */
function fundBeforeSign(
  typedData: ChainTypedData,
  body: DoBody,
  reads: EscrowReads,
  ctx: DoSignContext,
  found: DoFound
): DoSay | null {
  const facts = pickedFacts(body, found);
  const amount = amountIn(body);
  if (
    facts === null ||
    amount === null ||
    ctx.wallet === null ||
    reads.funds === null ||
    ctx.mostFee === null
  ) {
    throw new Error("The amount couldn't be checked against the wallet.");
  }
  const funds: Funds = {
    balance: reads.funds.balance,
    fee: walletFee(typedData, reads.funds.covers, ctx.mostFee),
  };
  const verdict = fundOpen(
    facts,
    askerOf(ctx.wallet, ctx),
    ctx.now,
    reads.currency,
    { amount, funds }
  );
  if (verdict.ok) {
    return null;
  }
  const say = refusalSay("ESCROW_FUND", verdict.refused);
  if (say === null) {
    throw new Error(`No words for ${verdict.refused}.`);
  }
  return say;
}

/** $fake6529 in base units, as words take an amount. */
const units = (value: bigint): DoSayValue => ({ kind: "amount", units: value });

/**
 * Whether money goes back to the connected wallet `here`, which the words
 * then call this wallet rather than give its address.
 */
const backHere = (facts: EscrowFacts, here: Hex | null): boolean =>
  here !== null && facts.refundTo.toLowerCase() === here.toLowerCase();

/**
 * Whom paying out `facts` pays, and how much: each payee's wallet, or a
 * prize's places, whose winners take them, and any share a prize pays no
 * one going back. `will`, for adding to one, says it as what happens once
 * it's paid out, and says where what isn't goes back.
 */
function payoutSays(
  facts: EscrowFacts,
  will: boolean,
  here: Hex | null
): DoSay[] {
  const says = facts.payouts.map(
    (payout): DoSay =>
      payout.payee === null
        ? {
            words: will
              ? "transactions.do.escrowFund.says.willPayPlace"
              : "transactions.do.escrowFund.says.paysPlace",
            values: { rank: payout.rank, amount: units(payout.amount) },
          }
        : {
            words: will
              ? "transactions.do.escrowFund.says.willPay"
              : "transactions.do.escrowFund.says.pays",
            values: { wallet: payout.payee, amount: units(payout.amount) },
          }
  );
  const rest: DoSay = backHere(facts, here)
    ? { words: "transactions.do.escrowFund.says.restHere" }
    : {
        words: "transactions.do.escrowFund.says.rest",
        values: { wallet: facts.refundTo },
      };
  return will || facts.prize ? [...says, rest] : says;
}

/** Sending `facts` back, or cancelling it: all it holds goes back. */
function backSays(facts: EscrowFacts, here: Hex | null): DoSay[] {
  if (facts.funded <= 0n) {
    return [{ words: "transactions.do.escrowFund.says.nothingBack" }];
  }
  const amount = units(facts.funded);
  return [
    backHere(facts, here)
      ? {
          words: "transactions.do.escrowFund.says.backHere",
          values: { amount },
        }
      : {
          words: "transactions.do.escrowFund.says.back",
          values: { amount, wallet: facts.refundTo },
        },
  ];
}

/** Adding `amount` to `facts`, once it is an amount the payment takes. */
const addSays = (facts: EscrowFacts, amount: bigint | null): DoSay[] =>
  amount !== null && amount > 0n && facts.funded + amount <= facts.target
    ? [
        {
          words: "transactions.do.escrowFund.says.adds",
          values: {
            amount: units(amount),
            after: units(facts.funded + amount),
            target: units(facts.target),
          },
        },
      ]
    : [];

/**
 * What each action does with the picked payment's money; `here` is the
 * connected wallet.
 */
const ESCROW_SAYS = {
  fund: (facts, body, here) => [
    ...addSays(facts, amountIn(body)),
    ...payoutSays(facts, true, here),
  ],
  release: (facts, _body, here) => payoutSays(facts, false, here),
  refund: (facts, _body, here) => backSays(facts, here),
  cancel: (facts, _body, here) => backSays(facts, here),
} as const satisfies Readonly<
  Record<
    EscrowAction,
    (facts: EscrowFacts, body: DoBody, here: Hex | null) => DoSay[]
  >
>;

/**
 * Where the money goes, said beside the form, from the picked payment's
 * own read. The check before signing shows the record's sentence and the
 * values the wallet signs, the payment's id among them, but not whom it
 * pays or where its money goes back, so the screen says that here.
 */
const escrowSays =
  (action: EscrowAction) =>
  (
    body: DoBody,
    _reads: EscrowReads,
    ctx: DoContext,
    found: DoFound
  ): readonly DoSay[] => {
    const facts = pickedFacts(body, found);
    return facts === null ? [] : ESCROW_SAYS[action](facts, body, ctx.wallet);
  };

/**
 * Ending `s`: whom it stops paying fees for, and that the rest of its
 * amount comes back, as much as was left at the list's read.
 */
const endSays = (s: Sponsorship): DoSay[] => [
  s.beneficiaries.length === 1
    ? { words: "transactions.do.sponsorEnd.says.endsOne" }
    : {
        words: "transactions.do.sponsorEnd.says.endsMany",
        values: { count: s.beneficiaries.length },
      },
  {
    words: "transactions.do.sponsorEnd.says.left",
    values: { left: units(s.left) },
  },
];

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
    readonly beforeSign?: DoEntry<EscrowReads>["beforeSign"];
  } = {}
): DoEntry {
  return doEntry<EscrowReads>({
    op: ESCROW_ACTION_OP[action],
    row: ESCROW_ACTION_ROW[action],
    slug,
    actor: escrowActor(action),
    reads: escrowReads(action),
    fields: { escrowId: escrowPick(action), ...more.fields },
    notes: escrowSays(action),
    guard: escrowGuard(action),
    ...(more.confirm === undefined ? {} : { confirm: more.confirm }),
    ...(more.beforeSign === undefined ? {} : { beforeSign: more.beforeSign }),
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
  notes: (body, list) => {
    const id = idIn(body, "allowanceId");
    const picked = list.sponsorships.find((s) => s.allowanceId === id);
    return picked === undefined ? [] : endSays(picked);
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
    beforeSign: fundBeforeSign,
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
