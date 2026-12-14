/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import {
  chainGateway,
  type ChainTypedData,
} from "@/lib/chain-identity/gateway";
import { readWalletBalance } from "@/lib/chain-identity/state";
import {
  readEscrow,
  readEscrowsFor,
  readSponsorships,
  type EscrowFacts,
  type EscrowList,
  type EscrowRow,
  type Sponsorship,
} from "@/lib/chain-money/reads";
import { MONEY_ENTRIES } from "@/lib/chain-transactions/do/entries/money";
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoFound,
} from "@/lib/chain-transactions/do/entry";
import { readCovers, type Cover } from "@/lib/chain-transactions/reads";

/**
 * The money group's /transactions/do screens: what each signs and for
 * whom, which held payments and sponsorships each reads and offers, and
 * the record's words for the refusal the chain would give a pick
 * (lib/chain-money/escrowGuards.ts and sponsorGuards.ts hold the rules).
 */

jest.mock("@/lib/chain-money/reads", () => ({
  ...jest.requireActual("@/lib/chain-money/reads"),
  readEscrow: jest.fn(),
  readEscrowsFor: jest.fn(),
  readSponsorships: jest.fn(),
}));

jest.mock("@/lib/chain-identity/state", () => ({
  ...jest.requireActual("@/lib/chain-identity/state"),
  readWalletBalance: jest.fn(),
}));

jest.mock("@/lib/chain-transactions/reads", () => ({
  ...jest.requireActual("@/lib/chain-transactions/reads"),
  readCovers: jest.fn(),
}));

const escrowRead = readEscrow as jest.Mock;
const escrowsRead = readEscrowsFor as jest.Mock;
const sponsorshipsRead = readSponsorships as jest.Mock;
const balanceRead = readWalletBalance as jest.Mock;
const coversRead = readCovers as jest.Mock;

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const CURRENCY = `0x${"c6".repeat(32)}` as Hex;
const WALLET = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b" as Hex;
const OTHER = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20" as Hex;
const IDENTITY = `0x${"1d".repeat(32)}` as Hex;
const FUNDING = `0x${"e1".repeat(32)}` as Hex;
const PAYING_ME = `0x${"e2".repeat(32)}` as Hex;
const PAID = `0x${"e3".repeat(32)}` as Hex;
const PRIZE = `0x${"e4".repeat(32)}` as Hex;
const ALLOWANCE = `0x${"a1".repeat(32)}` as Hex;

const signal = new AbortController().signal;
const ctx = (over: Partial<DoContext> = {}): DoContext => ({
  wallet: WALLET,
  identity: { id: IDENTITY, handle: "made-up" },
  params: {},
  signal,
  ...over,
});

const row = (escrowId: Hex, over: Partial<EscrowRow> = {}): EscrowRow => ({
  escrowId,
  roles: ["funder"],
  prize: false,
  status: "funding",
  assetId: CURRENCY,
  funded: 4n,
  target: 10n,
  deadline: NOW + DAY,
  resultTime: null,
  decisionId: null,
  ...over,
});

/** The wallet's list: one it funds, one paying it, one paid out, a prize. */
const LIST: EscrowList = {
  identity: IDENTITY,
  escrows: [
    row(FUNDING),
    row(PAYING_ME, { roles: ["payee"], status: "active", funded: 10n }),
    row(PAID, { status: "released", funded: 10n }),
    row(PRIZE, {
      roles: [],
      prize: true,
      status: "active",
      funded: 10n,
      resultTime: NOW - DAY,
      decisionId: `0x${"d1".repeat(32)}`,
    }),
  ],
  skipped: 0,
  complete: true,
};

/** A held payment's own read: the wallet funds it, OTHER releases it. */
const facts = (
  escrowId: Hex,
  over: Partial<EscrowFacts> = {}
): EscrowFacts => ({
  escrowId,
  prize: false,
  funder: WALLET,
  controller: { kind: "wallet", account: OTHER },
  assetId: CURRENCY,
  target: 10n,
  funded: 4n,
  status: "funding",
  decisionId: null,
  resultTime: null,
  deadline: NOW + DAY,
  refundTo: WALLET,
  payouts: [{ rank: 0, payee: OTHER, amount: 10n }],
  result: null,
  ...over,
});

const sponsorship = (over: Partial<Sponsorship> = {}): Sponsorship => ({
  allowanceId: ALLOWANCE,
  sponsor: WALLET,
  beneficiaries: [{ kind: "identity", value: IDENTITY }],
  ops: [0x0b02],
  perActionCap: 10n ** 16n,
  perBeneficiaryCap: 0n,
  totalCap: 10n ** 18n,
  perBeneficiaryDayCap: 0n,
  perBeneficiaryDayFailCap: 0n,
  flags: 0,
  expiresAt: NOW + 30 * DAY,
  left: 4n * 10n ** 17n,
  uses: [],
  ...over,
});

function entry(slug: string): DoEntry {
  const found = MONEY_ENTRIES.find((e) => e.slug === slug);
  if (found === undefined) {
    throw new Error(`no entry ${slug}`);
  }
  return found;
}

/**
 * An entry's reads for `c`, then its pick's items and the notes under
 * them; and for a body, what the pick's own read finds once an item is
 * picked, as the screen runs it, with what the screen says beside the
 * form, the guard's word and whom the change acts for.
 */
async function screen(slug: string, c: DoContext = ctx()) {
  const e = entry(slug);
  const reads = await e.reads?.(c);
  const named = Object.entries(e.fields ?? {}).find(
    ([, field]) => field.kind === "pick"
  );
  const name = named?.[0];
  const pick = named?.[1];
  const found = async (body: DoBody): Promise<DoFound> =>
    name === undefined ||
    pick?.kind !== "pick" ||
    pick.read === undefined ||
    body[name] === undefined
      ? {}
      : { [name]: await pick.read(body[name], c) };
  return {
    reads,
    items: pick?.kind === "pick" ? pick.items(reads, c) : [],
    notes: pick?.kind === "pick" ? (pick.notes?.(reads, c) ?? []) : [],
    found,
    says: async (body: DoBody) =>
      e.notes?.(body, reads, c, await found(body)) ?? [],
    guard: async (body: DoBody) =>
      e.guard?.(body, reads, c, await found(body)) ?? null,
    actor: async (body: DoBody) =>
      typeof e.actor === "function"
        ? e.actor(body, reads, c, await found(body))
        : e.actor,
  };
}

const GONE = { words: "transactions.records.refused.NOT_FOUND" };

/** A draft's header paying its own fee, and one a sponsorship pays. */
const OWN_FEE = { feeMode: 3, sponsorRef: `0x${"00".repeat(32)}` };
const SPONSORED = { feeMode: 1, sponsorRef: ALLOWANCE };

const typedData = (
  header: Readonly<Record<string, unknown>>
): ChainTypedData => ({
  domain: { name: "6529 Network", version: "1", salt: `0x${"ab".repeat(32)}` },
  primaryType: "EscrowFund",
  types: {},
  message: { header, body: {} },
});

/** A sponsorship covering the wallet, paying failed transactions or not. */
const cover = (paysFailures: boolean): Cover => ({
  allowanceId: ALLOWANCE,
  sponsor: OTHER,
  covers: ["0x0b02"],
  address: true,
  left: 10n ** 18n,
  expiresAt: NOW + DAY,
  paysFailures,
});

/**
 * The add-to-held-payment screen's look at Sign, as `s` read it, with the
 * fee limit the page showed and the draft's header.
 */
async function atSign(
  s: Awaited<ReturnType<typeof screen>>,
  body: DoBody,
  mostFee: bigint | null,
  header: Readonly<Record<string, unknown>> = OWN_FEE
) {
  return entry("add-to-held-payment").beforeSign?.(
    typedData(header),
    body,
    s.reads,
    { ...ctx(), mostFee, now: NOW },
    await s.found(body)
  );
}

const refused = (op: string, name: string) => ({
  words: `transactions.records.${op}.refused.${name}`,
});

const amount = (units: bigint) => ({ kind: "amount", units });
const time = (ms: number) => ({ kind: "time", ms });

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(NOW);
  jest.spyOn(chainGateway, "getOps").mockResolvedValue({
    ruleVersion: 16,
    currencyAsset: CURRENCY.toUpperCase() as Hex,
  });
  escrowsRead.mockReset().mockResolvedValue(LIST);
  escrowRead
    .mockReset()
    .mockImplementation((id: Hex) => Promise.resolve(facts(id)));
  sponsorshipsRead
    .mockReset()
    .mockResolvedValue({ sponsorships: [sponsorship()], complete: true });
  balanceRead.mockReset().mockResolvedValue(10n ** 18n);
  coversRead.mockReset().mockResolvedValue([]);
});

afterEach(() => jest.restoreAllMocks());

describe("the money screens", () => {
  it("sign each held payment action, for whom the payment picked says, and a sponsorship's end", () => {
    expect(
      MONEY_ENTRIES.map((e) => [
        e.slug,
        e.op,
        typeof e.actor === "function" ? "picked" : e.actor,
        e.confirm?.kind ?? null,
      ])
    ).toEqual([
      ["add-to-held-payment", "ESCROW_FUND", "picked", null],
      ["pay-out-held-payment", "ESCROW_RELEASE", "picked", "tick"],
      ["send-held-payment-back", "ESCROW_REFUND", "picked", null],
      ["cancel-held-payment", "ESCROW_CANCEL", "picked", "tick"],
      ["end-sponsorship", "FEE_SPONSOR_REVOKE", "wallet", null],
    ]);
    expect(entry("add-to-held-payment").fields?.["amount"]).toEqual({
      kind: "amount",
      min: 1n,
    });
  });

  it("offer each held payment an action may apply to by its title, and read only the one picked", async () => {
    const fund = await screen("add-to-held-payment");
    expect(escrowsRead).toHaveBeenCalledWith(WALLET, signal);
    expect(escrowRead).not.toHaveBeenCalled();
    const titleValues = { target: amount(10n), date: time(NOW + DAY) };
    expect(fund.items).toEqual([
      {
        key: FUNDING,
        value: FUNDING,
        say: { words: "transactions.do.escrowFund.held", values: titleValues },
        lines: [
          { words: "transactions.do.escrowFund.status.funding" },
          {
            words: "transactions.do.escrowFund.funded",
            values: { funded: amount(4n), target: amount(10n) },
          },
          { words: "transactions.do.escrowFund.role.funder" },
        ],
      },
    ]);
    expect(await fund.found({ escrowId: FUNDING })).toEqual({
      escrowId: facts(FUNDING),
    });
    expect(escrowRead.mock.calls).toEqual([[FUNDING, signal]]);

    escrowRead.mockClear();
    const release = await screen("pay-out-held-payment");
    expect(escrowRead).not.toHaveBeenCalled();
    expect(release.items).toEqual([
      {
        key: PRIZE,
        value: PRIZE,
        say: { words: "transactions.do.escrowFund.prize", values: titleValues },
        lines: [
          { words: "transactions.do.escrowFund.status.active" },
          {
            words: "transactions.do.escrowFund.funded",
            values: { funded: amount(10n), target: amount(10n) },
          },
        ],
      },
    ]);
  });

  it("read nothing of a wallet before one is connected, and never show an unreadable list as an empty one", async () => {
    const none = await screen("add-to-held-payment", ctx({ wallet: null }));
    expect(escrowsRead).not.toHaveBeenCalled();
    expect(none.items).toEqual([]);
    expect(none.notes).toEqual([]);
    expect(await none.guard({ escrowId: FUNDING, amount: 1n })).toBeNull();

    for (const answer of ["unknown", null]) {
      escrowsRead.mockResolvedValue(answer);
      await expect(screen("send-held-payment-back")).rejects.toThrow();
      sponsorshipsRead.mockResolvedValue(answer);
      await expect(screen("end-sponsorship")).rejects.toThrow();
    }
  });

  it("say under each pick what the list leaves out", async () => {
    escrowsRead.mockResolvedValue({ ...LIST, skipped: 1, complete: false });
    const fund = await screen("add-to-held-payment");
    expect(fund.items.map((item) => item.key)).toEqual([FUNDING]);
    expect(fund.notes).toEqual([
      { words: "transactions.do.escrowFund.skippedOne" },
      { words: "transactions.do.escrowFund.incomplete" },
    ]);

    escrowsRead.mockResolvedValue({ ...LIST, escrows: [], skipped: 3 });
    const cancel = await screen("cancel-held-payment");
    expect(cancel.notes).toEqual([
      { words: "transactions.do.escrowFund.none" },
      {
        words: "transactions.do.escrowFund.skippedMany",
        values: { count: 3 },
      },
    ]);

    sponsorshipsRead.mockResolvedValue({
      sponsorships: [sponsorship()],
      complete: false,
    });
    const end = await screen("end-sponsorship");
    expect(end.notes).toEqual([
      { words: "transactions.do.sponsorEnd.incomplete" },
    ]);
    sponsorshipsRead.mockResolvedValue({ sponsorships: [], complete: true });
    const nothing = await screen("end-sponsorship");
    expect(nothing.items).toEqual([]);
    expect(nothing.notes).toEqual([
      { words: "transactions.do.sponsorEnd.none" },
    ]);
    const away = await screen("end-sponsorship", ctx({ wallet: null }));
    expect(away.notes).toEqual([]);
  });

  it("refuse in the record's words what the chain would refuse of the pick", async () => {
    const fund = await screen("add-to-held-payment");
    expect(await fund.guard({ escrowId: FUNDING })).toBeNull();
    expect(await fund.guard({ escrowId: FUNDING, amount: 0n })).toEqual(
      refused("ESCROW_FUND", "FIELD_BOUND")
    );
    expect(await fund.guard({ escrowId: FUNDING, amount: 6n })).toBeNull();
    expect(await fund.guard({ escrowId: FUNDING, amount: 7n })).toEqual(
      refused("ESCROW_FUND", "OVERBOOKED")
    );
    expect(
      await fund.guard({ escrowId: FUNDING.toUpperCase(), amount: "7" })
    ).toEqual(refused("ESCROW_FUND", "OVERBOOKED"));
    expect(await fund.guard({})).toBeNull();

    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(facts(id, { status: "active", funded: 10n }))
    );
    escrowsRead.mockResolvedValue({
      ...LIST,
      escrows: [row(FUNDING, { roles: ["controller"], status: "active" })],
    });
    const release = await screen("pay-out-held-payment");
    expect(await release.guard({ escrowId: FUNDING })).toEqual(
      refused("ESCROW_RELEASE", "NOT_AUTHORIZED_FOR_OBJECT")
    );
    const asController = await screen(
      "pay-out-held-payment",
      ctx({ wallet: OTHER })
    );
    expect(await asController.guard({ escrowId: FUNDING })).toBeNull();
  });

  it("add no more than the wallet holds, and at Sign no more than it holds once the fee is taken", async () => {
    const SHORT = refused("ESCROW_FUND", "INSUFFICIENT_BALANCE");
    const six = { escrowId: FUNDING, amount: 6n };
    // FUNDING holds 4 of its 10, so up to 6 more fits it.
    balanceRead.mockResolvedValue(5n);
    const low = await screen("add-to-held-payment");
    expect(await low.guard(six)).toEqual(SHORT);
    expect(await low.guard({ escrowId: FUNDING, amount: 5n })).toBeNull();

    balanceRead.mockResolvedValue(9n);
    const fund = await screen("add-to-held-payment");
    expect(balanceRead).toHaveBeenLastCalledWith(WALLET, CURRENCY, signal);
    expect(coversRead).toHaveBeenLastCalledWith(WALLET, signal);
    expect(await fund.guard(six)).toBeNull();
    // At Sign, with the fee limit the page showed: 6 and a fee of 3 fit 9.
    expect(await atSign(fund, six, 3n)).toBeNull();
    expect(await atSign(fund, six, 4n)).toEqual(SHORT);
    expect(
      await atSign(fund, { escrowId: FUNDING, amount: 5n }, 4n)
    ).toBeNull();

    // A sponsorship that pays even a failed transaction's fee leaves the
    // wallet only the amount; one that doesn't, or one unread, doesn't.
    coversRead.mockResolvedValue([cover(true)]);
    const covered = await screen("add-to-held-payment");
    expect(await atSign(covered, six, 4n, SPONSORED)).toBeNull();
    expect(await atSign(covered, six, 4n)).toEqual(SHORT);
    coversRead.mockResolvedValue([cover(false)]);
    const partly = await screen("add-to-held-payment");
    expect(await atSign(partly, six, 4n, SPONSORED)).toEqual(SHORT);
    coversRead.mockResolvedValue(null);
    const unread = await screen("add-to-held-payment");
    expect(await atSign(unread, six, 4n, SPONSORED)).toEqual(SHORT);

    // Nothing is signed while the fee limit, the amount or the pick's own
    // read is missing.
    await expect(atSign(fund, six, null)).rejects.toThrow();
    await expect(atSign(fund, { escrowId: FUNDING }, 3n)).rejects.toThrow();
    escrowRead.mockResolvedValue(null);
    await expect(atSign(fund, six, 3n)).rejects.toThrow();

    // Only adding to one moves money from the wallet's own balance.
    expect(
      MONEY_ENTRIES.filter((e) => e.beforeSign !== undefined).map((e) => e.slug)
    ).toEqual(["add-to-held-payment"]);
    const back = await screen("send-held-payment-back");
    expect(back.reads).toMatchObject({ funds: null });
  });

  it("add to a held payment under rule version 17, which keeps the money bounds", async () => {
    jest.spyOn(chainGateway, "getOps").mockResolvedValue({
      ruleVersion: 17,
      currencyAsset: CURRENCY,
    });
    const fund = await screen("add-to-held-payment");
    expect(fund.items.map((item) => item.key)).toEqual([FUNDING]);
    expect(fund.notes).toEqual([]);
    expect(await fund.guard({ escrowId: FUNDING, amount: 6n })).toBeNull();
  });

  it("offer nothing to add to under rules newer than the money bounds, and say why", async () => {
    const NEWER = { words: "transactions.do.escrowFund.newRules" };
    jest.spyOn(chainGateway, "getOps").mockResolvedValue({
      ruleVersion: 18,
      currencyAsset: CURRENCY,
    });
    const fund = await screen("add-to-held-payment");
    expect(fund.items).toEqual([]);
    expect(fund.notes).toEqual([NEWER]);
    expect(await fund.guard({ escrowId: FUNDING, amount: 1n })).toEqual(NEWER);
    // The other actions check no amount against the bounds.
    const back = await screen("send-held-payment-back");
    expect(back.items.map((item) => item.key)).toEqual([PRIZE]);
    expect(back.notes).toEqual([]);
  });

  it("refuse a picked payment its own read finds gone, and stop at one it can't read", async () => {
    const fund = await screen("add-to-held-payment");
    expect(entry("add-to-held-payment").fields?.["escrowId"]).toMatchObject({
      kind: "pick",
      read: expect.any(Function),
    });
    escrowRead.mockResolvedValue(null);
    expect(await fund.guard({ escrowId: FUNDING, amount: 1n })).toEqual(GONE);
    const back = await screen("send-held-payment-back");
    expect(await back.guard({ escrowId: FUNDING })).toEqual(GONE);

    escrowRead.mockResolvedValue("unknown");
    await expect(
      fund.guard({ escrowId: FUNDING, amount: 1n })
    ).rejects.toThrow();
    escrowRead.mockRejectedValue(new Error("offline"));
    await expect(fund.found({ escrowId: FUNDING })).rejects.toThrow("offline");

    // Another payment's facts, or none, are never taken for the pick's.
    const guard = entry("add-to-held-payment").guard;
    for (const found of [{ escrowId: facts(PAID) }, { escrowId: null }, {}]) {
      expect(
        guard?.({ escrowId: FUNDING, amount: 1n }, fund.reads, ctx(), found)
      ).toEqual(GONE);
    }
  });

  it("act for the identity only where the chain has the payment's identity sign, else for the wallet", async () => {
    const alone = ctx({ identity: null });
    const funded = { status: "active", funded: 10n } as const;

    // A payment a wallet controls: that wallet pays it out, in no identity.
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(
        facts(id, {
          ...funded,
          controller: { kind: "wallet", account: WALLET },
        })
      )
    );
    const byWallet = await screen("pay-out-held-payment", alone);
    expect(await byWallet.actor({ escrowId: FUNDING })).toBe("wallet");
    expect(await byWallet.guard({ escrowId: FUNDING })).toBeNull();

    // One an identity controls: one of its wallets acts for it.
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(
        facts(id, {
          ...funded,
          controller: { kind: "identity", account: IDENTITY },
        })
      )
    );
    const byIdentity = await screen("pay-out-held-payment");
    expect(await byIdentity.actor({ escrowId: FUNDING })).toBe("identity");
    expect(await byIdentity.guard({ escrowId: FUNDING })).toBeNull();
    const cancelled = await screen("cancel-held-payment");
    expect(await cancelled.actor({ escrowId: FUNDING })).toBe("identity");

    // The funder cancels one it is still funding, for itself.
    escrowRead.mockImplementation((id: Hex) => Promise.resolve(facts(id)));
    const cancel = await screen("cancel-held-payment", alone);
    expect(await cancel.actor({ escrowId: FUNDING })).toBe("wallet");
    expect(await cancel.guard({ escrowId: FUNDING })).toBeNull();

    // Anyone pays out a prize once its result is counted.
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(
        facts(id, {
          ...funded,
          prize: true,
          controller: null,
          decisionId: `0x${"d1".repeat(32)}`,
          resultTime: NOW - DAY,
          result: "decided",
        })
      )
    );
    const prize = await screen("pay-out-held-payment", alone);
    expect(await prize.actor({ escrowId: PRIZE })).toBe("wallet");
    expect(await prize.guard({ escrowId: PRIZE })).toBeNull();

    // Before a pick, and for adding to one or sending one back: the wallet.
    expect(await prize.actor({})).toBe("wallet");
    escrowRead.mockImplementation((id: Hex) => Promise.resolve(facts(id)));
    const fund = await screen("add-to-held-payment");
    expect(await fund.actor({ escrowId: FUNDING })).toBe("wallet");
    const back = await screen("send-held-payment-back");
    expect(await back.actor({ escrowId: FUNDING })).toBe("wallet");
  });

  it("send a held payment back only once it is due, and cancel it only before its deadline", async () => {
    escrowsRead.mockResolvedValue({
      ...LIST,
      escrows: [row(FUNDING, { deadline: NOW - 1 })],
    });
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(facts(id, { deadline: NOW + DAY }))
    );
    const back = await screen("send-held-payment-back");
    expect(await back.guard({ escrowId: FUNDING })).toEqual(
      refused("ESCROW_REFUND", "ESCROW_NOT_DUE")
    );

    escrowsRead.mockResolvedValue(LIST);
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(facts(id, { deadline: NOW - 1 }))
    );
    const cancel = await screen("cancel-held-payment");
    expect(await cancel.guard({ escrowId: FUNDING })).toEqual(
      refused("ESCROW_CANCEL", "ESCROW_PAST_DEADLINE")
    );
  });

  it("end only a sponsorship the wallet set", async () => {
    const end = await screen("end-sponsorship");
    expect(sponsorshipsRead).toHaveBeenCalledWith(WALLET, signal);
    expect(end.items).toEqual([
      {
        key: ALLOWANCE,
        value: ALLOWANCE,
        say: {
          words: "transactions.do.sponsorEnd.left",
          values: {
            left: amount(4n * 10n ** 17n),
            total: amount(10n ** 18n),
            date: time(NOW + 30 * DAY),
          },
        },
        lines: [{ words: "transactions.do.sponsorEnd.forOne" }],
      },
    ]);
    expect(await end.guard({ allowanceId: ALLOWANCE })).toBeNull();

    const switched = await screen("end-sponsorship", ctx({ wallet: OTHER }));
    expect(switched.items).toEqual([]);
    expect(await switched.guard({ allowanceId: ALLOWANCE })).toEqual(
      refused("FEE_SPONSOR_REVOKE", "NOT_AUTHORIZED_FOR_OBJECT")
    );

    const away = await screen("end-sponsorship", ctx({ wallet: null }));
    expect(away.items).toEqual([]);
    expect(await away.guard({ allowanceId: ALLOWANCE })).toBeNull();
  });

  it("say beside the form, before signing, where the picked payment's money goes", async () => {
    const says = (words: string, values?: Record<string, unknown>) =>
      values === undefined
        ? { words: `transactions.do.escrowFund.says.${words}` }
        : { words: `transactions.do.escrowFund.says.${words}`, values };

    // Adding to one: what it then holds, whom it pays once paid out, and
    // where what it doesn't pay goes back, here to the connected wallet.
    const fund = await screen("add-to-held-payment");
    expect(await fund.says({})).toEqual([]);
    expect(await fund.says({ escrowId: FUNDING })).toEqual([
      says("willPay", { wallet: OTHER, amount: amount(10n) }),
      says("restHere"),
    ]);
    expect(await fund.says({ escrowId: FUNDING, amount: 6n })).toEqual([
      says("adds", {
        amount: amount(6n),
        after: amount(10n),
        target: amount(10n),
      }),
      says("willPay", { wallet: OTHER, amount: amount(10n) }),
      says("restHere"),
    ]);
    // An amount the payment can't take says nothing of what it then holds.
    expect(await fund.says({ escrowId: FUNDING, amount: 7n })).toHaveLength(2);

    // Paying one out: each payee and its amount; a prize's places, and
    // where a share no winner takes goes.
    const REFUND = `0x${"5e".repeat(20)}` as Hex;
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(
        facts(id, {
          status: "active",
          funded: 10n,
          refundTo: REFUND,
          payouts: [
            { rank: 0, payee: OTHER, amount: 7n },
            { rank: 0, payee: WALLET, amount: 3n },
          ],
        })
      )
    );
    const release = await screen(
      "pay-out-held-payment",
      ctx({ wallet: OTHER })
    );
    expect(await release.says({ escrowId: FUNDING })).toEqual([
      says("pays", { wallet: OTHER, amount: amount(7n) }),
      says("pays", { wallet: WALLET, amount: amount(3n) }),
    ]);
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(
        facts(id, {
          prize: true,
          controller: null,
          status: "active",
          funded: 10n,
          refundTo: REFUND,
          payouts: [
            { rank: 1, payee: null, amount: 6n },
            { rank: 2, payee: null, amount: 4n },
          ],
        })
      )
    );
    expect(await release.says({ escrowId: PRIZE })).toEqual([
      says("paysPlace", { rank: 1, amount: amount(6n) }),
      says("paysPlace", { rank: 2, amount: amount(4n) }),
      says("rest", { wallet: REFUND }),
    ]);
    const prizeFund = await screen("add-to-held-payment");
    expect(await prizeFund.says({ escrowId: PRIZE })).toEqual([
      says("willPayPlace", { rank: 1, amount: amount(6n) }),
      says("willPayPlace", { rank: 2, amount: amount(4n) }),
      says("rest", { wallet: REFUND }),
    ]);

    // Sending one back or cancelling it: all it holds, to its refund
    // wallet, or nothing when nothing was put in.
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(facts(id, { funded: 4n, refundTo: REFUND }))
    );
    for (const slug of ["send-held-payment-back", "cancel-held-payment"]) {
      const s = await screen(slug);
      expect(await s.says({ escrowId: FUNDING })).toEqual([
        says("back", { amount: amount(4n), wallet: REFUND }),
      ]);
      // To the connected wallet, it is this wallet, not its address.
      const home = await screen(slug, ctx({ wallet: REFUND }));
      expect(await home.says({ escrowId: FUNDING })).toEqual([
        says("backHere", { amount: amount(4n) }),
      ]);
    }
    escrowRead.mockImplementation((id: Hex) =>
      Promise.resolve(facts(id, { funded: 0n }))
    );
    const empty = await screen("cancel-held-payment");
    expect(await empty.says({ escrowId: FUNDING })).toEqual([
      says("nothingBack"),
    ]);

    // Nothing is said of a payment the read finds gone, or another's.
    escrowRead.mockResolvedValue(null);
    expect(await empty.says({ escrowId: FUNDING })).toEqual([]);
    expect(
      entry("pay-out-held-payment").notes?.(
        { escrowId: FUNDING },
        release.reads,
        ctx(),
        { escrowId: facts(PAID) }
      )
    ).toEqual([]);
  });

  it("say beside the form, before signing, whom a sponsorship stops paying for and what comes back", async () => {
    const end = await screen("end-sponsorship");
    expect(await end.says({})).toEqual([]);
    expect(await end.says({ allowanceId: ALLOWANCE })).toEqual([
      { words: "transactions.do.sponsorEnd.says.endsOne" },
      {
        words: "transactions.do.sponsorEnd.says.left",
        values: { left: amount(4n * 10n ** 17n) },
      },
    ]);
    sponsorshipsRead.mockResolvedValue({
      sponsorships: [
        sponsorship({
          beneficiaries: [
            { kind: "identity", value: IDENTITY },
            { kind: "wallet", value: OTHER },
          ],
        }),
      ],
      complete: true,
    });
    const two = await screen("end-sponsorship");
    expect(await two.says({ allowanceId: ALLOWANCE.toUpperCase() })).toEqual([
      {
        words: "transactions.do.sponsorEnd.says.endsMany",
        values: { count: 2 },
      },
      {
        words: "transactions.do.sponsorEnd.says.left",
        values: { left: amount(4n * 10n ** 17n) },
      },
    ]);
    expect(await two.says({ allowanceId: `0x${"b2".repeat(32)}` })).toEqual([]);
  });
});
