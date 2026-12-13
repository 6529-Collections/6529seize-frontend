/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { formatDecimalString } from "@/i18n/format";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { MONEY_BOUNDS } from "@/lib/chain-money/createChecks";
import {
  ESCROW_ACTION_OP,
  ESCROW_ACTIONS,
  escrowActions,
  escrowChoices,
  fundOpen,
  offeredActions,
  rowMayOffer,
  type EscrowAction,
  type EscrowAsker,
  type EscrowOpen,
} from "@/lib/chain-money/escrowGuards";
import type {
  EscrowFacts,
  EscrowRole,
  EscrowRow,
  EscrowStatus,
  PrizeResult,
} from "@/lib/chain-money/reads";
import { refusalKey } from "@/lib/chain-transactions/records";

/**
 * What a wallet may do to an escrow, against the 6529 validator's escrow
 * handlers (chain-exec `handlers/escrow.rs`, release 0.31.12) and the
 * validator app's own list of them (node-ui `escrow.js` actionsFor): who
 * may fund, release, send back and cancel, when, and which refusal the
 * chain gives first when one may not.
 */

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const CURRENCY = `0x${"c6".repeat(32)}` as Hex;
const OLD_CURRENCY = `0x${"c5".repeat(32)}` as Hex;
const FUNDER = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b" as Hex;
const CONTROLLER = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20" as Hex;
const STRANGER = "0x8f3e1d7c5b9a2e4f6d0c8b1a3e5f7d9c2b4a6e18" as Hex;
const IDENTITY = `0x${"1d".repeat(32)}` as Hex;

const funder: EscrowAsker = { wallet: FUNDER, identity: null };
const controller: EscrowAsker = { wallet: CONTROLLER, identity: null };
const member: EscrowAsker = { wallet: STRANGER, identity: IDENTITY };
const stranger: EscrowAsker = { wallet: STRANGER, identity: null };

const held = (over: Partial<EscrowFacts> = {}): EscrowFacts => ({
  escrowId: `0x${"e5".repeat(32)}`,
  prize: false,
  funder: FUNDER,
  controller: { kind: "wallet", account: CONTROLLER },
  assetId: CURRENCY,
  target: 10n,
  funded: 4n,
  status: "funding",
  decisionId: null,
  resultTime: null,
  deadline: NOW + DAY,
  refundTo: FUNDER,
  payouts: [{ rank: 0, payee: CONTROLLER, amount: 10n }],
  result: null,
  ...over,
});

const prize = (over: Partial<EscrowFacts> = {}): EscrowFacts =>
  held({
    prize: true,
    controller: null,
    decisionId: `0x${"d1".repeat(32)}`,
    resultTime: NOW - 8 * DAY,
    payouts: [{ rank: 1, payee: null, amount: 10n }],
    result: "open",
    ...over,
  });

/** Each action's outcome: "ok", or the refusal's name. */
const refused = (
  e: EscrowFacts,
  who: EscrowAsker,
  now = NOW
): Record<EscrowAction, string> => {
  const all = escrowActions(e, who, now, CURRENCY);
  const say = (o: EscrowOpen) => (o.ok ? "ok" : o.refused);
  return {
    fund: say(all.fund),
    release: say(all.release),
    refund: say(all.refund),
    cancel: say(all.cancel),
  };
};

describe("a held payment being funded", () => {
  it("lets its funder add to it or cancel it, before the deadline", () => {
    expect(refused(held(), funder)).toEqual({
      fund: "ok",
      release: "ESCROW_NOT_FUNDED",
      refund: "ESCROW_NOT_DUE",
      cancel: "ok",
    });
    expect(offeredActions(held(), funder, NOW, CURRENCY)).toEqual([
      "fund",
      "cancel",
    ]);
  });

  it("lets no one else add to it or cancel it", () => {
    expect(refused(held(), controller)).toEqual({
      fund: "NOT_AUTHORIZED_FOR_OBJECT",
      release: "ESCROW_NOT_FUNDED",
      refund: "ESCROW_NOT_DUE",
      cancel: "NOT_AUTHORIZED_FOR_OBJECT",
    });
  });

  it("sends the money back to anyone's ask at the deadline, and nothing else", () => {
    const at = NOW + DAY;
    expect(refused(held(), funder, at)).toEqual({
      fund: "ESCROW_PAST_DEADLINE",
      release: "ESCROW_NOT_FUNDED",
      refund: "ok",
      cancel: "ESCROW_PAST_DEADLINE",
    });
    expect(offeredActions(held(), stranger, at, CURRENCY)).toEqual(["refund"]);
    // A millisecond before, it is still the funder's.
    expect(offeredActions(held(), stranger, at - 1, CURRENCY)).toEqual([]);
  });

  it("takes no more than it still needs, nor more than the wallet holds once the fee is taken", () => {
    const e = held();
    const fund = (amount: bigint, balance?: bigint) =>
      fundOpen(e, funder, NOW, CURRENCY, {
        amount,
        funds: balance === undefined ? null : { balance, fee: 3n },
      });
    expect(fund(6n)).toEqual({ ok: true, principal: null });
    expect(fund(7n)).toEqual({ ok: false, refused: "OVERBOOKED" });
    // The chain takes the fee first: 6 and a fee of up to 3 need 9.
    expect(fund(6n, 9n).ok).toBe(true);
    expect(fund(6n, 8n)).toEqual({
      ok: false,
      refused: "INSUFFICIENT_BALANCE",
    });
    // A sponsorship that pays even a failed one leaves the fee at 0.
    expect(
      fundOpen(e, funder, NOW, CURRENCY, {
        amount: 6n,
        funds: { balance: 6n, fee: 0n },
      }).ok
    ).toBe(true);
  });

  it("takes an amount from 1 to the supply cap before anything else, and none yet typed as no amount", () => {
    // The step-6 bound comes first, even for a wallet that may not add.
    for (const amount of [0n, MONEY_BOUNDS.maxAmount + 1n]) {
      expect(fundOpen(held(), stranger, NOW, CURRENCY, { amount })).toEqual({
        ok: false,
        refused: "FIELD_BOUND",
      });
    }
    expect(fundOpen(held(), funder, NOW, CURRENCY, { amount: 1n }).ok).toBe(
      true
    );
    expect(fundOpen(held(), funder, NOW, CURRENCY)).toEqual({
      ok: true,
      principal: null,
    });
    expect(fundOpen(held({ funded: 10n }), funder, NOW, CURRENCY)).toEqual({
      ok: false,
      refused: "OVERBOOKED",
    });
  });
});

describe("a funded held payment", () => {
  const e = held({ funded: 10n, status: "active" });

  it("is its controller's to pay out or cancel, before the deadline", () => {
    expect(refused(e, controller)).toEqual({
      fund: "NOT_AUTHORIZED_FOR_OBJECT",
      release: "ok",
      refund: "ESCROW_NOT_DUE",
      cancel: "ok",
    });
    expect(refused(e, funder)).toEqual({
      fund: "OVERBOOKED",
      release: "NOT_AUTHORIZED_FOR_OBJECT",
      refund: "ESCROW_NOT_DUE",
      cancel: "NOT_AUTHORIZED_FOR_OBJECT",
    });
  });

  it("is an identity controller's to sign for, from any of its wallets", () => {
    const byIdentity = held({
      funded: 10n,
      status: "active",
      controller: { kind: "identity", account: IDENTITY },
    });
    const all = escrowActions(byIdentity, member, NOW, CURRENCY);
    expect(all.release).toEqual({ ok: true, principal: IDENTITY });
    expect(all.cancel).toEqual({ ok: true, principal: IDENTITY });
    // The same wallet outside the identity may not.
    expect(refused(byIdentity, stranger).release).toBe(
      "NOT_AUTHORIZED_FOR_OBJECT"
    );
  });

  it("goes back at the deadline, and its controller can no longer act", () => {
    expect(refused(e, controller, NOW + DAY)).toEqual({
      fund: "NOT_AUTHORIZED_FOR_OBJECT",
      release: "ESCROW_PAST_DEADLINE",
      refund: "ok",
      cancel: "ESCROW_PAST_DEADLINE",
    });
  });
});

describe("a prize", () => {
  it("pays out to anyone's ask once counted with winners, late too", () => {
    const e = prize({ funded: 10n, status: "active", result: "decided" });
    expect(refused(e, stranger)).toEqual({
      fund: "NOT_AUTHORIZED_FOR_OBJECT",
      release: "ok",
      refund: "ESCROW_NOT_DUE",
      cancel: "NOT_AUTHORIZED_FOR_OBJECT",
    });
    // Funded, it is never sent back: past the deadline it still pays out.
    expect(refused(e, stranger, NOW + 2 * DAY)).toMatchObject({
      release: "ok",
      refund: "ESCROW_NOT_DUE",
    });
  });

  it.each<[PrizeResult, string, string]>([
    ["open", "ESCROW_CONDITION_UNMET", "ESCROW_NOT_DUE"],
    ["not_decided", "ESCROW_CONDITION_UNMET", "ok"],
    ["never", "ESCROW_CONDITION_UNMET", "ok"],
  ])(
    "funded, with the result %s: release %s, send back %s",
    (result, release, refund) => {
      const e = prize({ funded: 10n, status: "active", result });
      expect(refused(e, stranger)).toMatchObject({ release, refund });
    }
  );

  it("goes back once a skipped result leaves it unfunded, or at the deadline", () => {
    expect(refused(prize({ result: "not_decided" }), stranger).refund).toBe(
      "ok"
    );
    expect(refused(prize(), stranger).refund).toBe("ESCROW_NOT_DUE");
    expect(refused(prize(), stranger, NOW + DAY).refund).toBe("ok");
  });

  it("is cancelled only by its funder, and only while being funded", () => {
    expect(refused(prize(), funder).cancel).toBe("ok");
    expect(
      refused(prize({ funded: 10n, status: "active" }), funder).cancel
    ).toBe("NOT_AUTHORIZED_FOR_OBJECT");
  });
});

describe("any escrow", () => {
  it.each<EscrowStatus>(["released", "refunded", "cancelled"])(
    "allows nothing once %s",
    (status) => {
      expect(refused(held({ status }), funder)).toEqual({
        fund: "ESCROW_TERMINAL",
        release: "ESCROW_TERMINAL",
        refund: "ESCROW_TERMINAL",
        cancel: "ESCROW_TERMINAL",
      });
    }
  );

  it("allows nothing on money in a currency the chain no longer uses", () => {
    const e = held({ assetId: OLD_CURRENCY });
    expect(new Set(Object.values(refused(e, funder, NOW + DAY)))).toEqual(
      new Set(["ESCROW_ASSET_RETIRED"])
    );
  });

  it("has words for every refusal it names", () => {
    const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
    const cases = [
      [held(), funder, NOW],
      [held(), controller, NOW + DAY],
      [held({ status: "active", funded: 10n }), funder, NOW],
      [held({ status: "active", funded: 10n }), controller, NOW + DAY],
      [prize({ status: "active", funded: 10n }), stranger, NOW],
      [held({ status: "released" }), funder, NOW],
      [held({ assetId: OLD_CURRENCY }), funder, NOW],
    ] as const;
    const missing = cases.flatMap(([e, who, now]) => {
      const all = escrowActions(e, who, now, CURRENCY);
      return ESCROW_ACTIONS.flatMap((a) => {
        const o = all[a];
        if (o.ok) {
          return [];
        }
        const key = refusalKey(ESCROW_ACTION_OP[a], { name: o.refused });
        return key !== null && Object.hasOwn(messages, key)
          ? []
          : [`${a}:${o.refused}`];
      });
    });
    expect(missing).toEqual([]);
    // Its own words, not the shared ones, where the escrow says more: the
    // amount's bounds, and a balance short of the amount plus the fee.
    for (const name of [
      "NOT_AUTHORIZED_FOR_OBJECT",
      "FIELD_BOUND",
      "INSUFFICIENT_BALANCE",
    ]) {
      expect(refusalKey("ESCROW_FUND", { name })).toBe(
        `transactions.records.ESCROW_FUND.refused.${name}`
      );
    }
    expect(
      messages["transactions.records.ESCROW_FUND.refused.INSUFFICIENT_BALANCE"]
    ).toMatch(/fee/);
    // The bound's words name the supply cap in whole $fake6529, as the
    // bound the guard checks it with.
    const WHOLE = 10n ** 18n;
    expect(MONEY_BOUNDS.maxAmount % WHOLE).toBe(0n);
    expect(
      messages["transactions.records.ESCROW_FUND.refused.FIELD_BOUND"]
    ).toContain(
      `no more than ${formatDecimalString("en-US", String(MONEY_BOUNDS.maxAmount / WHOLE))} $fake6529`
    );
  });
});

describe("the wallet's list, for a picker", () => {
  const row = (over: Partial<EscrowRow> = {}): EscrowRow => ({
    escrowId: `0x${"e5".repeat(32)}`,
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

  it("offers each action only on rows that may allow it", () => {
    const rows = [
      row(),
      row({ escrowId: `0x${"01".repeat(32)}`, status: "refunded" }),
      row({
        escrowId: `0x${"02".repeat(32)}`,
        roles: ["controller"],
        status: "active",
        funded: 10n,
      }),
      row({ escrowId: `0x${"03".repeat(32)}`, deadline: NOW }),
    ];
    const ids = (action: (typeof ESCROW_ACTIONS)[number]) =>
      escrowChoices(rows, action, NOW, CURRENCY).map((r) =>
        r.escrowId.slice(2, 4)
      );
    expect(ids("fund")).toEqual(["e5"]);
    expect(ids("release")).toEqual(["02"]);
    expect(ids("refund")).toEqual(["03"]);
    expect(ids("cancel")).toEqual(["e5", "02"]);
  });

  /**
   * Every escrow the full read would let the asker act on is in the list
   * for that action: the list never hides one. Each asker carries the
   * roles the list gives it: the funder; the controller, its wallet's or
   * its identity's; a payee, which allows nothing more.
   */
  it("never leaves out an escrow its own read would allow", () => {
    const STATUSES: EscrowStatus[] = [
      "funding",
      "active",
      "released",
      "refunded",
      "cancelled",
    ];
    const RESULTS: PrizeResult[] = ["decided", "not_decided", "open", "never"];
    const TIMES = [NOW - 1, NOW + DAY - 1, NOW + DAY, NOW + 9 * DAY];
    const escrows: EscrowFacts[] = STATUSES.flatMap((status) =>
      [4n, 10n].flatMap((funded) =>
        [CURRENCY, OLD_CURRENCY].flatMap((assetId) => [
          held({ status, funded, assetId }),
          held({
            status,
            funded,
            assetId,
            controller: { kind: "identity", account: IDENTITY },
          }),
          ...RESULTS.map((result) =>
            prize({ status, funded, assetId, result })
          ),
        ])
      )
    );
    const rolesOf = (e: EscrowFacts, who: EscrowAsker): EscrowRole[] => {
      if (who.wallet === e.funder) {
        return ["funder"];
      }
      const c = e.controller;
      return c !== null &&
        (c.account === who.wallet || c.account === who.identity)
        ? ["controller"]
        : ["payee"];
    };
    const hidden: string[] = [];
    const allowed = new Set<string>();
    for (const e of escrows) {
      for (const who of [funder, controller, member, stranger]) {
        const row: EscrowRow = {
          escrowId: e.escrowId,
          roles: rolesOf(e, who),
          prize: e.prize,
          status: e.status,
          assetId: e.assetId,
          funded: e.funded,
          target: e.target,
          deadline: e.deadline,
          resultTime: e.resultTime,
          decisionId: e.decisionId,
        };
        for (const now of TIMES) {
          const all = escrowActions(e, who, now, CURRENCY);
          for (const action of ESCROW_ACTIONS) {
            if (all[action].ok) {
              allowed.add(action);
              if (!rowMayOffer(row, action, now, CURRENCY)) {
                hidden.push(`${action} ${e.status} ${row.roles[0]} ${now}`);
              }
            }
          }
        }
      }
    }
    expect(hidden).toEqual([]);
    // Each action is allowed somewhere among them, so the check covers it.
    expect([...allowed].sort()).toEqual([...ESCROW_ACTIONS].sort());
  });
});
