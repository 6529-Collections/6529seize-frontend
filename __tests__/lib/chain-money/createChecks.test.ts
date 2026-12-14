/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { encodeCe } from "@/lib/chain/codec/ce";
import {
  escrowCreateBody,
  escrowCreateProblem,
  MONEY_BOUNDS,
  sponsorSetProblem,
  type EscrowInput,
  type HeldEscrowInput,
  type PrizeEscrowInput,
} from "@/lib/chain-money/createChecks";
import {
  ESCROW_CREATE_BODY,
  FEE_SPONSOR_SET_BODY,
  type FeeSponsorSetBody,
} from "@/lib/chain-money/ops";

/**
 * A new escrow's and a new sponsorship's checks against the 6529
 * validator's step 6 (chain-tx `escrow.rs` check_create, `sponsor.rs`
 * check_set, release 0.31.12): each rule and its bounds, the first that
 * fails named, the bodies written in the chain's order, and a mixed-case
 * address checked as Send checks one.
 */

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const UNIT = 10n ** 18n;
const CURRENCY = `0x${"c6".repeat(32)}` as Hex;
const SIGNER = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b" as Hex;
const A = "0x1111111111111111111111111111111111111111" as Hex;
const B = "0x2222222222222222222222222222222222222222" as Hex;
const IDENTITY = `0x${"1d".repeat(32)}` as Hex;
const DECISION = `0x${"d1".repeat(32)}` as Hex;
/** An address written with its EIP-55 checksum, and with one letter off. */
const CHECKSUMMED = "0x52908400098527886E0F7030069857D2E4169EE7" as Hex;
const MISTYPED = "0x52908400098527886E0F7030069857D2E4169Ee7" as Hex;
const ctx = { signer: SIGNER, notBefore: NOW };
/** `n` payees, each paid 1, the first wallets after zero. */
const payees = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    payee: `0x${(i + 1).toString(16).padStart(40, "0")}` as Hex,
    amount: 1n,
  }));

const held = (over: Partial<HeldEscrowInput> = {}): HeldEscrowInput => ({
  kind: "held",
  target: 3n * UNIT,
  initialAmount: UNIT,
  controller: { kind: "wallet", account: A },
  deadline: NOW + 30 * DAY,
  refundTo: null,
  payouts: [
    { payee: B, amount: 2n * UNIT },
    { payee: A, amount: UNIT },
  ],
  ...over,
});

const prize = (over: Partial<PrizeEscrowInput> = {}): PrizeEscrowInput => ({
  kind: "prize",
  target: 10n,
  initialAmount: 10n,
  decisionId: DECISION,
  resultTime: NOW + 10 * DAY,
  deadline: NOW + 17 * DAY,
  refundTo: null,
  payouts: [
    { rank: 2, amount: 3n },
    { rank: 1, amount: 7n },
  ],
  ...over,
});

describe("a new escrow", () => {
  it("passes as a held payment and as a prize", () => {
    expect(escrowCreateProblem(held(), ctx)).toBeNull();
    expect(
      escrowCreateProblem(
        held({ controller: { kind: "identity", account: IDENTITY } }),
        ctx
      )
    ).toBeNull();
    expect(escrowCreateProblem(prize(), ctx)).toBeNull();
  });

  it.each<[string, EscrowInput, string, number]>([
    ["no target", held({ target: 0n }), "TARGET_RANGE", 0],
    [
      "a target over the supply",
      held({ target: MONEY_BOUNDS.maxAmount + 1n }),
      "TARGET_RANGE",
      0,
    ],
    [
      "more in now than the target",
      held({ initialAmount: 3n * UNIT + 1n }),
      "INITIAL_OVER_TARGET",
      0,
    ],
    [
      "no controller",
      held({ controller: { kind: "wallet", account: `0x${"0".repeat(40)}` } }),
      "CONTROLLER_MISSING",
      0,
    ],
    [
      "an identity controller as a wallet",
      held({ controller: { kind: "identity", account: A } }),
      "CONTROLLER_MISSING",
      0,
    ],
    [
      "a wallet controller with its checksum wrong",
      held({ controller: { kind: "wallet", account: MISTYPED } }),
      "CONTROLLER_CHECKSUM",
      0,
    ],
    [
      "a prize without its decision",
      prize({ decisionId: `0x${"0".repeat(64)}` }),
      "DECISION_MISSING",
      0,
    ],
    [
      "a prize without a result time",
      prize({ resultTime: 0 }),
      "DECISION_MISSING",
      0,
    ],
    ["a deadline now", held({ deadline: NOW }), "DEADLINE_PAST", 0],
    [
      "a deadline past 350 days",
      held({ deadline: NOW + 350 * DAY + 1 }),
      "DEADLINE_TOO_FAR",
      0,
    ],
    [
      "a prize's deadline within 7 days of its result",
      prize({ deadline: NOW + 17 * DAY - 1 }),
      "DEADLINE_BEFORE_SETTLING",
      0,
    ],
    [
      "a prize's deadline before its result",
      prize({ resultTime: NOW + 20 * DAY, deadline: NOW + 17 * DAY }),
      "DEADLINE_BEFORE_SETTLING",
      0,
    ],
    [
      "money back to something not an address",
      held({ refundTo: IDENTITY }),
      "REFUND_TO_SHAPE",
      0,
    ],
    [
      "money back to an address with its checksum wrong",
      held({ refundTo: MISTYPED }),
      "REFUND_TO_CHECKSUM",
      0,
    ],
    [
      "money back to the signer",
      held({ refundTo: `0x${SIGNER.slice(2).toUpperCase()}` as Hex }),
      "REFUND_TO_SIGNER",
      0,
    ],
    ["no payouts", held({ payouts: [] }), "NO_PAYOUTS", 0],
    [
      "17 payouts",
      held({ target: 17n, initialAmount: 0n, payouts: payees(17) }),
      "TOO_MANY_PAYOUTS",
      0,
    ],
    [
      "a payout to no one",
      held({
        payouts: [
          { payee: B, amount: 2n * UNIT },
          { payee: `0x${"0".repeat(40)}`, amount: UNIT },
        ],
      }),
      "PAYEE_MISSING",
      2,
    ],
    [
      "a payee with its checksum wrong",
      held({
        payouts: [
          { payee: B, amount: 2n * UNIT },
          { payee: MISTYPED, amount: UNIT },
        ],
      }),
      "PAYEE_CHECKSUM",
      2,
    ],
    [
      "a payout of nothing",
      held({
        payouts: [
          { payee: B, amount: 3n * UNIT },
          { payee: A, amount: 0n },
        ],
      }),
      "PAYOUT_ZERO",
      2,
    ],
    [
      "a payee twice",
      held({
        payouts: [
          { payee: A, amount: 2n * UNIT },
          { payee: A, amount: UNIT },
        ],
      }),
      "PAYEE_TWICE",
      2,
    ],
    [
      "a place past 16",
      prize({ payouts: [{ rank: 17, amount: 10n }] }),
      "PLACE_RANGE",
      1,
    ],
    [
      "a place twice",
      prize({
        payouts: [
          { rank: 1, amount: 5n },
          { rank: 1, amount: 5n },
        ],
      }),
      "PLACE_TWICE",
      2,
    ],
    [
      "payouts that don't add up to the target",
      held({ target: 3n * UNIT + 1n }),
      "PAYOUTS_NOT_TARGET",
      0,
    ],
  ])("refuses %s", (_, input, want, item) => {
    expect(escrowCreateProblem(input, ctx)).toEqual({ problem: want, item });
  });

  it("allows 16 payouts, 16 places, and checksummed or one-case addresses", () => {
    expect(
      escrowCreateProblem(
        held({ target: 16n, initialAmount: 0n, payouts: payees(16) }),
        ctx
      )
    ).toBeNull();
    expect(
      escrowCreateProblem(
        prize({
          target: 16n,
          payouts: Array.from({ length: 16 }, (_, i) => ({
            rank: i + 1,
            amount: 1n,
          })),
        }),
        ctx
      )
    ).toBeNull();
    for (const address of [
      CHECKSUMMED,
      CHECKSUMMED.toLowerCase() as Hex,
      `0x${CHECKSUMMED.slice(2).toUpperCase()}` as Hex,
    ]) {
      expect(
        escrowCreateProblem(
          held({
            controller: { kind: "wallet", account: address },
            refundTo: address,
            payouts: [
              { payee: B, amount: 2n * UNIT },
              { payee: address, amount: UNIT },
            ],
          }),
          ctx
        )
      ).toBeNull();
    }
  });

  it("allows a deadline exactly 350 days on, and a prize's exactly 7 days after its result", () => {
    expect(
      escrowCreateProblem(held({ deadline: NOW + 350 * DAY }), ctx)
    ).toBeNull();
    expect(
      escrowCreateProblem(prize({ deadline: NOW + 17 * DAY }), ctx)
    ).toBeNull();
  });

  it("names the first rule that fails, in the chain's order", () => {
    expect(
      escrowCreateProblem(held({ target: 0n, deadline: NOW, payouts: [] }), ctx)
        ?.problem
    ).toBe("TARGET_RANGE");
    expect(
      escrowCreateProblem(held({ deadline: NOW, payouts: [] }), ctx)?.problem
    ).toBe("DEADLINE_PAST");
  });

  it("writes a held payment's payees in address order", () => {
    const body = escrowCreateBody(held(), CURRENCY);
    expect(body).toEqual({
      template: 1,
      assetId: CURRENCY,
      target: 3n * UNIT,
      initialAmount: UNIT,
      controllerKind: 2,
      controller: `0x${"0".repeat(24)}${A.slice(2)}`,
      decisionId: `0x${"0".repeat(64)}`,
      resultTime: 0n,
      deadline: BigInt(NOW + 30 * DAY),
      refundTo: `0x${"0".repeat(40)}`,
      payouts: [
        { rank: 0, payee: A, amount: UNIT },
        { rank: 0, payee: B, amount: 2n * UNIT },
      ],
    });
    expect(() => encodeCe(ESCROW_CREATE_BODY, body)).not.toThrow();
  });

  it("writes a prize's places in order, paid to whoever wins them", () => {
    const body = escrowCreateBody(prize({ refundTo: A }), CURRENCY);
    expect(body).toMatchObject({
      template: 2,
      controllerKind: 0,
      controller: `0x${"0".repeat(64)}`,
      decisionId: DECISION,
      resultTime: BigInt(NOW + 10 * DAY),
      refundTo: A,
      payouts: [
        { rank: 1, payee: `0x${"0".repeat(40)}`, amount: 7n },
        { rank: 2, payee: `0x${"0".repeat(40)}`, amount: 3n },
      ],
    });
    expect(() => encodeCe(ESCROW_CREATE_BODY, body)).not.toThrow();
  });
});

describe("a new sponsorship", () => {
  const running = new Set([0x0102, 0x0601, 0x0a01]);
  const sctx = { ...ctx, running };
  const word = (a: Hex) => `0x${"0".repeat(24)}${a.slice(2)}` as Hex;
  const body = (over: Partial<FeeSponsorSetBody> = {}): FeeSponsorSetBody => ({
    beneficiaries: [
      { kind: 1, value: IDENTITY },
      { kind: 2, value: word(A) },
    ],
    ops: [0x0102, 0x0601],
    perActionCap: UNIT / 100n,
    perBeneficiaryCap: 0n,
    totalCap: 5n * UNIT,
    perBeneficiaryDayCap: 0n,
    perBeneficiaryDayFailCap: 0n,
    flags: 0,
    expiresAt: BigInt(NOW + 30 * DAY),
    ...over,
  });

  it("passes, and encodes", () => {
    expect(sponsorSetProblem(body(), sctx)).toBeNull();
    expect(
      sponsorSetProblem(
        body({
          flags: 5,
          perBeneficiaryDayCap: 1n,
          perBeneficiaryDayFailCap: 1n,
        }),
        sctx
      )
    ).toBeNull();
    expect(() => encodeCe(FEE_SPONSOR_SET_BODY, body())).not.toThrow();
  });

  /** `n` identities, in the chain's set order. */
  const identities = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      kind: 1,
      value: `0x${(i + 1).toString(16).padStart(64, "0")}` as Hex,
    }));
  /** `n` operation codes from 0x0601, ascending. */
  const codes = (n: number) => Array.from({ length: n }, (_, i) => 0x0601 + i);

  it("allows 8 to pay for and 32 kinds of transaction", () => {
    expect(
      sponsorSetProblem(
        body({ beneficiaries: identities(8), ops: codes(32) }),
        { ...sctx, running: new Set(codes(32)) }
      )
    ).toBeNull();
  });

  it.each<[string, Partial<FeeSponsorSetBody>, string]>([
    ["no one to pay for", { beneficiaries: [] }, "NO_BENEFICIARIES"],
    [
      "9 to pay for",
      { beneficiaries: identities(9) },
      "TOO_MANY_BENEFICIARIES",
    ],
    ["33 kinds of transaction", { ops: codes(33) }, "TOO_MANY_OPS"],
    [
      "a zero wallet",
      { beneficiaries: [{ kind: 2, value: `0x${"0".repeat(64)}` }] },
      "BENEFICIARY_MISSING",
    ],
    [
      "a wallet that isn't an address",
      { beneficiaries: [{ kind: 2, value: IDENTITY }] },
      "BENEFICIARY_MISSING",
    ],
    [
      "the sponsor's own wallet",
      { beneficiaries: [{ kind: 2, value: word(SIGNER) }] },
      "BENEFICIARY_SELF",
    ],
    ["nothing to pay for", { ops: [] }, "NO_OPS"],
    ["a sponsorship's own setting", { ops: [0x0a01] }, "OP_NOT_SPONSORED"],
    [
      "an operation the chain doesn't run",
      { ops: [0x0b01] },
      "OP_NOT_SPONSORED",
    ],
    ["no cap per transaction", { perActionCap: 0n }, "PER_ACTION_RANGE"],
    [
      "a cap per identity over the supply",
      { perBeneficiaryCap: MONEY_BOUNDS.maxAmount + 1n },
      "PER_BENEFICIARY_RANGE",
    ],
    ["nothing set aside", { totalCap: 0n }, "TOTAL_RANGE"],
    [
      "more set aside than the supply",
      { totalCap: MONEY_BOUNDS.maxAmount + 1n },
      "TOTAL_RANGE",
    ],
    [
      "a day's cap over the supply",
      { perBeneficiaryDayCap: MONEY_BOUNDS.maxAmount + 1n },
      "DAY_RANGE",
    ],
    [
      "a day's failure cap over the supply",
      { flags: 1, perBeneficiaryDayFailCap: MONEY_BOUNDS.maxAmount + 1n },
      "DAY_FAIL_RANGE",
    ],
    ["failures without a cap", { flags: 1 }, "FAILURES_NEED_CAP"],
    [
      "a failure cap it doesn't use",
      { perBeneficiaryDayFailCap: 1n },
      "FAIL_CAP_UNUSED",
    ],
    ["an unknown setting", { flags: 2 }, "FLAGS"],
    [
      "tips without a day's cap",
      { flags: 5, perBeneficiaryDayFailCap: 1n },
      "TIPS_NEED_DAY_CAP",
    ],
    ["an end now", { expiresAt: BigInt(NOW) }, "ENDS_PAST"],
    [
      "an end past a year",
      { expiresAt: BigInt(NOW + 365 * DAY + 1) },
      "ENDS_TOO_FAR",
    ],
  ])("refuses %s", (_, over, want) => {
    expect(sponsorSetProblem(body(over), sctx)).toBe(want);
  });

  it("allows an end exactly a year on", () => {
    expect(
      sponsorSetProblem(body({ expiresAt: BigInt(NOW + 365 * DAY) }), sctx)
    ).toBeNull();
  });
});
