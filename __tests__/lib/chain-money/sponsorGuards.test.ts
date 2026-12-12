/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { encodeCe } from "@/lib/chain/codec/ce";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { FEE_SPONSOR_SET_BODY } from "@/lib/chain-money/ops";
import type { Sponsorship } from "@/lib/chain-money/reads";
import {
  beneficiariesOf,
  beneficiaryRefusal,
  endChoices,
  NOT_SPONSORED,
  opsOf,
  revokeRefusal,
  setRefusal,
  sponsorableOps,
} from "@/lib/chain-money/sponsorGuards";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import { refusalKey } from "@/lib/chain-transactions/records";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * Fee sponsorships against the 6529 validator at release 0.31.12: what
 * one may pay for (chain-tx `sponsor.rs` NO_SPONSOR), the set order its
 * body's lists must be in, and the refusals of chain-exec
 * `handlers/sponsor.rs` the page can see first.
 */

const WALLET = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b" as Hex;
const OTHER = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20" as Hex;
const IDENTITY = `0x${"1d".repeat(32)}` as Hex;
const UNIT = 10n ** 18n;

const sponsorship = (over: Partial<Sponsorship> = {}): Sponsorship => ({
  allowanceId: `0x${"a1".repeat(32)}`,
  sponsor: WALLET,
  beneficiaries: [{ kind: "identity", value: IDENTITY }],
  ops: [0x0901],
  perActionCap: UNIT / 100n,
  perBeneficiaryCap: 0n,
  totalCap: 5n * UNIT,
  perBeneficiaryDayCap: 0n,
  perBeneficiaryDayFailCap: 0n,
  flags: 0,
  expiresAt: 1_800_000_000_000,
  left: 5n * UNIT,
  uses: [],
  ...over,
});

describe("what a sponsorship can pay for", () => {
  it("is every operation the chain runs, less those none pays for", () => {
    const schemas = opSchemasOf(CHAIN_OPS.filter((op) => op.listed));
    const can = sponsorableOps(schemas);
    const codes = can.map((op) => op.code);
    expect(codes).toEqual([...codes].sort((a, b) => a - b));
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.filter((code) => NOT_SPONSORED.has(code))).toEqual([]);
    expect(can).toContainEqual({ code: 0x0901, name: "BALANCE_TRANSFER" });
    // The chain's list: claims, keeping or leaving an identity, a
    // sponsorship's own setting and ending, and the paid channels.
    expect([...NOT_SPONSORED].sort((a, b) => a - b)).toEqual([
      0x010d, 0x010e, 0x0903, 0x0905, 0x0a01, 0x0a02, 0x1010, 0x1012, 0x1013,
    ]);
    const run = new Set(schemas.map((s) => s.opType));
    expect(
      [...run].filter((c) => !NOT_SPONSORED.has(c) && !codes.includes(c))
    ).toEqual([]);
  });
});

describe("ending a sponsorship", () => {
  it("is its sponsor's, while it stands", () => {
    expect(revokeRefusal(sponsorship(), WALLET)).toBeNull();
    expect(
      revokeRefusal(sponsorship(), WALLET.toUpperCase() as Hex)
    ).toBeNull();
    expect(revokeRefusal(sponsorship(), OTHER)).toBe(
      "NOT_AUTHORIZED_FOR_OBJECT"
    );
    expect(revokeRefusal(null, WALLET)).toBe("NOT_FOUND");
  });

  it("offers only the wallet's own", () => {
    const mine = sponsorship();
    const theirs = sponsorship({
      allowanceId: `0x${"b2".repeat(32)}`,
      sponsor: OTHER,
    });
    expect(endChoices([mine, theirs], WALLET)).toEqual([mine]);
  });

  it("says each refusal in its own words", () => {
    const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
    for (const name of ["NOT_FOUND", "NOT_AUTHORIZED_FOR_OBJECT"]) {
      const key = refusalKey("FEE_SPONSOR_REVOKE", { name });
      expect(key).toBe(
        `transactions.records.FEE_SPONSOR_REVOKE.refused.${name}`
      );
      expect(Object.hasOwn(messages, key as string)).toBe(true);
    }
  });
});

describe("setting a sponsorship", () => {
  it.each([
    ["PERSON", "ACTIVE", null],
    ["SHARED", "HELD", null],
    ["person", "active", null],
    ["PERSON", "LEFT", "TARGET_INACTIVE"],
    ["AGENT", "ACTIVE", "TARGET_INACTIVE"],
  ])("pays for a %s identity that is %s: %s", (kind, status, want) => {
    expect(beneficiaryRefusal({ kind, status })).toBe(want);
  });

  it("has its own words for an identity it can't pay for, and a short balance", () => {
    const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
    for (const name of ["TARGET_INACTIVE", "INSUFFICIENT_BALANCE"]) {
      const key = refusalKey("FEE_SPONSOR_SET", { name });
      expect(key).toBe(`transactions.records.FEE_SPONSOR_SET.refused.${name}`);
      expect(Object.hasOwn(messages, key as string)).toBe(true);
    }
    expect(
      messages[
        "transactions.records.FEE_SPONSOR_SET.refused.INSUFFICIENT_BALANCE"
      ]
    ).toMatch(/fee/);
  });

  it("sets aside only what the wallet holds once the fee is taken", () => {
    const funds = { balance: 5n * UNIT, fee: UNIT / 100n };
    expect(setRefusal({ totalCap: 5n * UNIT - UNIT / 100n }, funds)).toBeNull();
    expect(setRefusal({ totalCap: 5n * UNIT - UNIT / 100n + 1n }, funds)).toBe(
      "INSUFFICIENT_BALANCE"
    );
  });

  it("writes its lists in the chain's set order, each once", () => {
    const beneficiaries = beneficiariesOf([
      { kind: "wallet", value: OTHER },
      { kind: "identity", value: `0x${"ff".repeat(32)}` },
      { kind: "wallet", value: WALLET.toUpperCase() as Hex },
      { kind: "identity", value: IDENTITY },
      { kind: "wallet", value: OTHER },
    ]);
    expect(beneficiaries).toEqual([
      { kind: 1, value: IDENTITY },
      { kind: 1, value: `0x${"ff".repeat(32)}` },
      { kind: 2, value: `0x${"00".repeat(12)}${OTHER.slice(2)}` },
      { kind: 2, value: `0x${"00".repeat(12)}${WALLET.slice(2)}` },
    ]);
    const ops = opsOf([0x0601, 0x0102, 0x0601, 0x0b02]);
    expect(ops).toEqual([0x0102, 0x0601, 0x0b02]);
    expect(() =>
      encodeCe(FEE_SPONSOR_SET_BODY, {
        beneficiaries: beneficiaries ?? [],
        ops,
        perActionCap: 1n,
        perBeneficiaryCap: 0n,
        totalCap: 1n,
        perBeneficiaryDayCap: 0n,
        perBeneficiaryDayFailCap: 0n,
        flags: 0,
        expiresAt: 1n,
      })
    ).not.toThrow();
  });

  it("names no one it can't write", () => {
    expect(beneficiariesOf([{ kind: "wallet", value: IDENTITY }])).toBeNull();
    expect(beneficiariesOf([{ kind: "identity", value: WALLET }])).toBeNull();
  });

  it("takes a mixed-case wallet only with its checksum right, as Send does", () => {
    const checksummed = "0x52908400098527886E0F7030069857D2E4169EE7" as Hex;
    expect(beneficiariesOf([{ kind: "wallet", value: checksummed }])).toEqual([
      {
        kind: 2,
        value: `0x${"00".repeat(12)}${checksummed.slice(2).toLowerCase()}`,
      },
    ]);
    expect(
      beneficiariesOf([
        {
          kind: "wallet",
          value: "0x52908400098527886E0F7030069857D2E4169Ee7" as Hex,
        },
      ])
    ).toBeNull();
  });
});
