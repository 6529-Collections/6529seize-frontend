/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  escrowFacts,
  readEscrow,
  readEscrowsFor,
  readSponsorship,
  readSponsorships,
} from "@/lib/chain-money/reads";

/**
 * The money screens' reads, each fed the answer the 6529 validator's
 * gateway gives at release 0.31.12: `escrows.rs` escrow_json and the
 * list's rows, `sponsors.rs` allowance_json, with amounts and 64-bit
 * times as decimal strings.
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const UNIT = 10n ** 18n;
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const CURRENCY = `0x${"c6".repeat(32)}`;
const ESCROW = `0x${"e5".repeat(32)}` as Hex;
const DECISION = `0x${"d1".repeat(32)}`;
const IDENTITY = `0x${"1d".repeat(32)}`;
const FUNDER = "0x9C1F2E3D4C5B6A7980716253443526170819FA0B";
const PAYEE = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20";
const ALLOWANCE = `0x${"a1".repeat(32)}` as Hex;

beforeEach(() => get.mockReset());

/** A held payment of 1.5 $fake6529 half funded, its controller an identity. */
const held = {
  escrowId: ESCROW,
  template: "controlled",
  funder: FUNDER,
  controller: { kind: "identity", account: IDENTITY },
  assetId: CURRENCY,
  target: ((3n * UNIT) / 2n).toString(),
  funded: ((3n * UNIT) / 4n).toString(),
  status: "funding",
  decisionId: null,
  resultTime: null,
  deadline: String(NOW + 10 * DAY),
  refundTo: FUNDER,
  endRuns: [],
  payouts: [{ rank: 0, payee: PAYEE, amount: ((3n * UNIT) / 2n).toString() }],
  result: null,
};

/** A prize of 7 wei, funded, its result counted with winners. */
const prize = {
  ...held,
  template: "prize",
  controller: null,
  target: "7",
  funded: "7",
  status: "active",
  decisionId: DECISION,
  resultTime: String(NOW - DAY),
  payouts: [
    { rank: 1, payee: null, amount: "4" },
    { rank: 2, payee: null, amount: "3" },
  ],
  result: { state: "decided", decisionId: DECISION, time: String(NOW - DAY) },
};

describe("GET /v1/escrows/{escrowId}", () => {
  it("reads a held payment at the head, every amount exact", async () => {
    get.mockResolvedValueOnce(held);
    const read = await readEscrow(ESCROW);
    expect(get).toHaveBeenCalledWith(`/v1/escrows/${ESCROW}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
    expect(read).toEqual({
      escrowId: ESCROW,
      prize: false,
      funder: FUNDER.toLowerCase(),
      controller: { kind: "identity", account: IDENTITY },
      assetId: CURRENCY,
      target: 1_500_000_000_000_000_000n,
      funded: 750_000_000_000_000_000n,
      status: "funding",
      decisionId: null,
      resultTime: null,
      deadline: NOW + 10 * DAY,
      refundTo: FUNDER.toLowerCase(),
      payouts: [
        {
          rank: 0,
          payee: PAYEE,
          amount: 1_500_000_000_000_000_000n,
        },
      ],
      result: null,
    });
  });

  it("reads a prize, its places for whoever wins them", async () => {
    get.mockResolvedValueOnce(prize);
    expect(await readEscrow(ESCROW)).toMatchObject({
      prize: true,
      controller: null,
      target: 7n,
      funded: 7n,
      status: "active",
      decisionId: DECISION,
      resultTime: NOW - DAY,
      result: "decided",
      payouts: [
        { rank: 1, payee: null, amount: 4n },
        { rank: 2, payee: null, amount: 3n },
      ],
    });
  });

  it("names a wallet controller as a wallet", () => {
    expect(
      escrowFacts({
        ...held,
        controller: { kind: "address", account: PAYEE },
      })?.controller
    ).toEqual({ kind: "wallet", account: PAYEE });
  });

  it("is null once the escrow is gone", async () => {
    get.mockResolvedValueOnce(null);
    expect(await readEscrow(ESCROW)).toBeNull();
  });

  it.each([
    ["a status it can't name", { ...held, status: "paused" }],
    ["a template it can't name", { ...held, template: "auction" }],
    ["an amount as a number", { ...held, target: 1.5e18 }],
    ["a fractional amount", { ...held, funded: "0.5" }],
    ["a held payment without a controller", { ...held, controller: null }],
    ["a held payment with a result", { ...held, result: prize.result }],
    ["a prize with a controller", { ...prize, controller: held.controller }],
    ["a prize without its result", { ...prize, result: null }],
    ["a prize place with a payee", { ...prize, payouts: held.payouts }],
    ["a held payee missing", { ...held, payouts: prize.payouts }],
  ])("is unknown for %s", async (_, answer) => {
    get.mockResolvedValueOnce(answer);
    expect(await readEscrow(ESCROW)).toBe("unknown");
  });
});

describe("GET /v1/escrows/for/{address}", () => {
  const row = {
    escrowId: ESCROW,
    roles: ["funder", "refund"],
    template: "controlled",
    status: "funding",
    assetId: CURRENCY,
    funded: "1",
    target: "2",
    deadline: String(NOW + DAY),
    resultTime: null,
    decisionId: null,
  };

  it("reads the list's first page, leaving out rows it can't read", async () => {
    get.mockResolvedValueOnce({
      address: FUNDER.toLowerCase(),
      identity: IDENTITY,
      escrows: [
        row,
        { ...row, status: "paused" },
        {
          ...row,
          roles: ["payee"],
          template: "prize",
          resultTime: String(NOW),
          decisionId: DECISION,
        },
      ],
      complete: true,
      asOf: { height: 10 },
    });
    const list = await readEscrowsFor(FUNDER);
    expect(get).toHaveBeenCalledWith(
      `/v1/escrows/for/${FUNDER.toLowerCase()}`,
      {
        signal: undefined,
        query: { at: "head", limit: 100 },
        nullOn404: true,
      }
    );
    expect(list).toEqual({
      identity: IDENTITY,
      skipped: 1,
      complete: true,
      escrows: [
        {
          escrowId: ESCROW,
          roles: ["funder", "refund"],
          prize: false,
          status: "funding",
          assetId: CURRENCY,
          funded: 1n,
          target: 2n,
          deadline: NOW + DAY,
          resultTime: null,
          decisionId: null,
        },
        expect.objectContaining({
          roles: ["payee"],
          prize: true,
          resultTime: NOW,
          decisionId: DECISION,
        }),
      ],
    });
  });

  it("says when the node's index may be missing some", async () => {
    get.mockResolvedValueOnce({
      address: FUNDER,
      identity: null,
      escrows: [],
      complete: false,
    });
    expect(await readEscrowsFor(FUNDER)).toMatchObject({ complete: false });
  });

  it("is unknown for another wallet's list", async () => {
    get.mockResolvedValueOnce({
      address: PAYEE,
      identity: null,
      escrows: [row],
      complete: true,
    });
    expect(await readEscrowsFor(FUNDER)).toBe("unknown");
  });
});

describe("GET /v1/sponsors", () => {
  const allowance = {
    allowanceId: ALLOWANCE,
    sponsor: FUNDER,
    beneficiaries: [
      { kind: "identity", value: IDENTITY },
      { kind: "address", value: PAYEE },
    ],
    ops: [
      { code: "0x010f", name: "IDENTITY_JOIN" },
      { code: "0x0901", name: "BALANCE_TRANSFER" },
    ],
    perActionCap: (UNIT / 100n).toString(),
    perBeneficiaryCap: "0",
    totalCap: (5n * UNIT).toString(),
    perBeneficiaryDayCap: "0",
    perBeneficiaryDayFailCap: "0",
    flags: 0,
    expiresAt: String(NOW + 30 * DAY),
    left: "4999999999999999999",
    uses: [{ slot: 0, spent: "1", daySpent: "1", dayFailures: 0 }],
  };

  it("reads one sponsorship, its amounts exact", async () => {
    get.mockResolvedValueOnce(allowance);
    expect(await readSponsorship(ALLOWANCE)).toEqual({
      allowanceId: ALLOWANCE,
      sponsor: FUNDER.toLowerCase(),
      beneficiaries: [
        { kind: "identity", value: IDENTITY },
        { kind: "wallet", value: PAYEE },
      ],
      ops: [0x010f, 0x0901],
      perActionCap: 10_000_000_000_000_000n,
      perBeneficiaryCap: 0n,
      totalCap: 5_000_000_000_000_000_000n,
      perBeneficiaryDayCap: 0n,
      perBeneficiaryDayFailCap: 0n,
      flags: 0,
      expiresAt: NOW + 30 * DAY,
      left: 4_999_999_999_999_999_999n,
      uses: [{ slot: 0, spent: 1n, daySpent: 1n, dayFailures: 0 }],
    });
    expect(get).toHaveBeenCalledWith(`/v1/sponsors/${ALLOWANCE}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
  });

  it("is null once it has ended", async () => {
    get.mockResolvedValueOnce(null);
    expect(await readSponsorship(ALLOWANCE)).toBeNull();
  });

  it("is unknown for an amount it can't read", async () => {
    get.mockResolvedValueOnce({ ...allowance, left: "-1" });
    expect(await readSponsorship(ALLOWANCE)).toBe("unknown");
  });

  it("reads a wallet's sponsorships, every one its own", async () => {
    get.mockResolvedValueOnce({
      sponsor: FUNDER.toLowerCase(),
      allowances: [allowance],
      complete: true,
      asOf: { height: 10 },
    });
    const list = await readSponsorships(FUNDER);
    expect(get).toHaveBeenCalledWith(
      `/v1/sponsors/by-sponsor/${FUNDER.toLowerCase()}`,
      {
        signal: undefined,
        query: { at: "head", limit: 100 },
        nullOn404: true,
      }
    );
    expect(list).toMatchObject({
      complete: true,
      sponsorships: [{ allowanceId: ALLOWANCE }],
    });
  });

  it("is unknown when a listed one is another wallet's", async () => {
    get.mockResolvedValueOnce({
      sponsor: FUNDER,
      allowances: [{ ...allowance, sponsor: PAYEE }],
      complete: true,
    });
    expect(await readSponsorships(FUNDER)).toBe("unknown");
  });
});
