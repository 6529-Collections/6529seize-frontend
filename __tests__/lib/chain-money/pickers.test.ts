/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { formatUtcDateTime } from "@/i18n/format";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import {
  escrowPickList,
  exactAmount,
  sponsorshipPickList,
  type PickList,
} from "@/lib/chain-money/pickers";
import type { EscrowRow, Sponsorship } from "@/lib/chain-money/reads";

/**
 * The money pickers: which of the wallet's escrows and sponsorships each
 * offers, in words that exist, every amount exact.
 */

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const UNIT = 10n ** 18n;
const CURRENCY = `0x${"c6".repeat(32)}` as Hex;
const WALLET = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b" as Hex;
const OTHER = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20" as Hex;
const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

const keysOf = (list: PickList): string[] => [
  ...list.rows.flatMap((r) => [r.title.key, ...r.lines.map((l) => l.key)]),
  ...list.notes.map((n) => n.key),
];

const row = (over: Partial<EscrowRow> = {}): EscrowRow => ({
  escrowId: `0x${"e5".repeat(32)}`,
  roles: ["funder", "refund"],
  prize: false,
  status: "funding",
  assetId: CURRENCY,
  funded: UNIT + 1n,
  target: 1_234n * UNIT,
  deadline: NOW + DAY,
  resultTime: null,
  decisionId: null,
  ...over,
});

describe("an amount in a picker", () => {
  it.each([
    [1n, "0.000000000000000001"],
    [UNIT / 2n, "0.5"],
    [UNIT, "1"],
    [1_234_567n * UNIT + 1n, "1,234,567.000000000000000001"],
    [0n, "0"],
  ])("writes %s base units as %s, never rounded", (units, text) => {
    expect(exactAmount("en-US", units)).toBe(text);
  });
});

describe("the escrow picker", () => {
  it("lists the wallet's escrows an action may apply to, in words that exist", () => {
    const list = escrowPickList(
      {
        identity: null,
        escrows: [
          row(),
          row({ escrowId: `0x${"01".repeat(32)}`, roles: ["payee"] }),
        ],
        skipped: 0,
        complete: true,
      },
      "fund",
      NOW,
      CURRENCY,
      "en-US"
    );
    expect(list.rows.map((r) => r.id)).toEqual([`0x${"e5".repeat(32)}`]);
    expect(list.rows[0]?.title).toEqual({
      key: "transactions.do.escrowFund.held",
      values: {
        target: "1,234",
        date: formatUtcDateTime("en-US", NOW + DAY),
      },
    });
    expect(list.rows[0]?.lines).toContainEqual({
      key: "transactions.do.escrowFund.funded",
      values: { funded: "1.000000000000000001", target: "1,234" },
    });
    expect(list.notes).toEqual([]);
    expect(keysOf(list).filter((k) => !Object.hasOwn(messages, k))).toEqual([]);
  });

  it("tells two of the wallet's held payments apart by the title alone", () => {
    const list = escrowPickList(
      {
        identity: null,
        escrows: [
          row(),
          row({ escrowId: `0x${"02".repeat(32)}`, target: 1_235n * UNIT }),
          row({ escrowId: `0x${"03".repeat(32)}`, deadline: NOW + 2 * DAY }),
          row({
            escrowId: `0x${"04".repeat(32)}`,
            prize: true,
            resultTime: NOW - DAY,
            decisionId: `0x${"d1".repeat(32)}`,
          }),
        ],
        skipped: 0,
        complete: true,
      },
      "fund",
      NOW,
      CURRENCY,
      "en-US"
    );
    const titles = list.rows.map((r) =>
      Object.entries(r.title.values ?? {}).reduce(
        (text, [name, value]) => text.replace(`{${name}}`, value),
        messages[r.title.key] ?? ""
      )
    );
    expect(titles).toHaveLength(4);
    expect(new Set(titles).size).toBe(4);
    expect(titles[3]).toMatch(/^Prize of 1,234 \$fake6529, deadline /);
  });

  it("says when none fits, some can't be shown, or the list may be partial", () => {
    const list = escrowPickList(
      { identity: null, escrows: [row()], skipped: 2, complete: false },
      "release",
      NOW,
      CURRENCY,
      "en-US"
    );
    expect(list.rows).toEqual([]);
    expect(list.notes).toEqual([
      { key: "transactions.do.escrowFund.none" },
      {
        key: "transactions.do.escrowFund.skippedMany",
        values: { count: "2" },
      },
      { key: "transactions.do.escrowFund.incomplete" },
    ]);
    expect(keysOf(list).filter((k) => !Object.hasOwn(messages, k))).toEqual([]);
  });

  it("has words for every status and role", () => {
    for (const status of [
      "funding",
      "active",
      "released",
      "refunded",
      "cancelled",
    ]) {
      expect(
        messages[`transactions.do.escrowFund.status.${status}`]
      ).toBeDefined();
    }
    for (const role of ["funder", "controller", "payee", "refund"]) {
      expect(messages[`transactions.do.escrowFund.role.${role}`]).toBeDefined();
    }
  });
});

describe("the sponsorship picker", () => {
  const sponsorship = (over: Partial<Sponsorship> = {}): Sponsorship => ({
    allowanceId: `0x${"a1".repeat(32)}`,
    sponsor: WALLET,
    beneficiaries: [{ kind: "wallet", value: OTHER }],
    ops: [0x0901],
    perActionCap: UNIT,
    perBeneficiaryCap: 0n,
    totalCap: 5n * UNIT,
    perBeneficiaryDayCap: 0n,
    perBeneficiaryDayFailCap: 0n,
    flags: 0,
    expiresAt: NOW + 30 * DAY,
    left: 5n * UNIT - 7n,
    uses: [],
    ...over,
  });

  it("lists only the wallet's own, with what each has left exactly", () => {
    const list = sponsorshipPickList(
      {
        sponsorships: [
          sponsorship(),
          sponsorship({ allowanceId: `0x${"b2".repeat(32)}`, sponsor: OTHER }),
        ],
        complete: true,
      },
      WALLET,
      "en-US"
    );
    expect(list.rows.map((r) => r.id)).toEqual([`0x${"a1".repeat(32)}`]);
    expect(list.rows[0]?.title).toEqual({
      key: "transactions.do.sponsorEnd.left",
      values: {
        left: "4.999999999999999993",
        total: "5",
        date: formatUtcDateTime("en-US", NOW + 30 * DAY),
      },
    });
    expect(keysOf(list).filter((k) => !Object.hasOwn(messages, k))).toEqual([]);
  });

  it("says when there is none to end", () => {
    const list = sponsorshipPickList(
      { sponsorships: [], complete: false },
      WALLET,
      "en-US"
    );
    expect(list.notes.map((n) => n.key)).toEqual([
      "transactions.do.sponsorEnd.none",
      "transactions.do.sponsorEnd.incomplete",
    ]);
  });
});
