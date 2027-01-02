/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  readCovers,
  readHeld,
  readIdentityByHandle,
  readOps,
  readWalletRules,
} from "@/lib/chain-transactions/reads";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The Transactions screens' gateway reads, each fed the answer the 6529
 * validator's gateway gives at release 0.31.10, with the types its route
 * writes: u64 and up as strings where the route writes them so (held.rs
 * expiresAt, sentAt and pendingExpiryMs; sponsors.rs expiresAt), an
 * address sender as its 20 bytes, the wallet's Policy v2 as wallets.rs
 * policy_json writes it, and /v1/ops at its full top level.
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityByHandle: jest.fn() },
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const UNIT = 10n ** 18n;
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const WALLET: Hex = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b";
const HELPER: Hex = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20";
const SENDER: Hex = "0x8f3e1d7c5b9a2e4f6d0c8b1a3e5f7d9c2b4a6e18";
const word = (a: string) => `0x${"00".repeat(12)}${a.slice(2)}`;

beforeEach(() => get.mockReset());

it("looks up the full handle without falling back to the ordinary owner", async () => {
  const byHandle = chainGateway.getIdentityByHandle as jest.Mock;
  const identity = { handle: "t-northlight", primary: WALLET };
  byHandle
    .mockResolvedValueOnce(identity)
    .mockResolvedValueOnce({ handle: "northlight", primary: HELPER })
    .mockResolvedValueOnce(null);
  await expect(readIdentityByHandle(identity.handle)).resolves.toEqual(
    identity
  );
  await expect(readIdentityByHandle(identity.handle)).resolves.toBe("unknown");
  await expect(readIdentityByHandle(identity.handle)).resolves.toBeNull();
  expect(byHandle).toHaveBeenCalledTimes(3);
  expect(byHandle).toHaveBeenLastCalledWith("t-northlight", undefined);
});

describe("GET /v1/ops", () => {
  // routes.rs ops_json: the rule set's figures and each listed op.
  const answer = {
    ruleVersion: 16,
    currencyAsset: `0x${"c6".repeat(32)}`,
    rejoinWaitMs: DAY,
    maxValidityMs: DAY,
    assetCreateFee: "0",
    nft: null,
    policyDelayMs: String(2 * DAY),
    recoveryDelayMs: String(30 * DAY),
    policyFeePerDay: (10n * UNIT).toString(),
    maxProposalMs: String(30 * DAY),
    maxApprovalsPerTx: 43,
    fit: null,
    ops: CHAIN_OPS.filter((op) => op.listed).map((op) => ({
      opType: op.opType,
      opVersion: op.opVersion,
      name: op.name,
      primaryType: op.primaryType,
      body: op.body,
      variant: op.variant,
      principalZero: false,
    })),
  };

  it("reads the rule version, currency, validity and every listed name", async () => {
    get.mockResolvedValue(answer);
    const facts = await readOps();
    expect(facts?.ruleVersion).toBe(16);
    expect(facts?.maxValidityMs).toBe(DAY);
    expect(facts?.currencyAsset).toBe(answer.currencyAsset);
    expect(facts?.names.size).toBe(100);
    expect(facts?.names.has("PENDING_CLAIM")).toBe(true);
    expect(facts?.names.has("VALIDATOR_ENROLL")).toBe(false);
  });
});

describe("GET /v1/held/{address}", () => {
  // held.rs: u64s as strings, an address sender as its 20 bytes.
  const answer = {
    address: WALLET,
    usedChain: true,
    holdsNow: true,
    waitingForYou: [
      {
        pendingId: `0x0905${"0".repeat(59)}1`,
        amount: (25n * UNIT).toString(),
        expiresAt: String(NOW + 3 * DAY),
        sentAt: String(NOW - 27 * DAY),
        txId: `0x${"e1".repeat(32)}`,
        sender: SENDER,
      },
    ],
    yourWaitingSends: [],
    complete: true,
    counts: { asSender: 0, asRecipient: 1, limit: 64, recipientLimit: 64 },
    minPendingAmount: UNIT.toString(),
    pendingExpiryMs: String(30 * DAY),
    claimMaxItems: 16,
  };

  it("reads string times as times and the 20-byte sender as an address", async () => {
    get.mockResolvedValue(answer);
    const facts = await readHeld(WALLET);
    expect(facts).not.toBe("unknown");
    if (facts === null || facts === "unknown") {
      throw new Error("no facts");
    }
    expect(facts.waitingForYou).toEqual([
      {
        pendingId: answer.waitingForYou[0]?.pendingId,
        other: SENDER,
        amount: 25n * UNIT,
        expiresAt: NOW + 3 * DAY,
        sentAt: NOW - 27 * DAY,
        txId: answer.waitingForYou[0]?.txId,
      },
    ]);
    expect(facts.expiryMs).toBe(30 * DAY);
    expect(facts.minPending).toBe(UNIT);
    expect(facts.claimMax).toBe(16);
  });

  it("gives null for a gateway with no held read (404)", async () => {
    get.mockResolvedValue(null);
    expect(await readHeld(WALLET)).toBeNull();
  });
});

describe("GET /v1/wallets/{address}", () => {
  // wallets.rs wallet, with policy_json's two-signer policy: MONEY and
  // POLICY need both keys, RECOVERY the second, EVERYDAY the wallet alone.
  const member = (index: number, address: Hex) => ({
    index,
    kind: 1,
    kindName: "wallet",
    id: word(address),
    address,
  });
  const answer = (live: boolean) => ({
    wallet: WALLET,
    balance: (40n * UNIT).toString(),
    timeMs: NOW,
    policy: {
      version: 2,
      members: [member(0, WALLET), member(1, HELPER)],
      nodes: [
        { class: 1, op: 1, inputs: [], arg: "0x00" },
        { class: 1, op: 1, inputs: [], arg: "0x01" },
        { class: 1, op: 2, inputs: [0, 1], arg: "0x" },
        { class: 2, op: 1, inputs: [], arg: "0x00" },
        { class: 2, op: 1, inputs: [], arg: "0x01" },
        { class: 2, op: 2, inputs: [0, 1], arg: "0x" },
        { class: 3, op: 1, inputs: [], arg: "0x01" },
        { class: 4, op: 1, inputs: [], arg: "0x00" },
      ],
      rules: {
        money: { all: [{ member: 0 }, { member: 1 }] },
        policy: { all: [{ member: 0 }, { member: 1 }] },
        recovery: { member: 1 },
        everyday: { member: 0 },
      },
      dailyLimit: (10n * UNIT).toString(),
      recoveryDelayDays: 30,
      soloStop: null,
    },
    seq: 3,
    lock: live
      ? {
          locker: HELPER,
          confirmed: 1,
          sinceMs: NOW - DAY,
          lapseAtMs: null,
          live: true,
          heldByRecovery: false,
        }
      : null,
    lockCooldown: [],
    pending: null,
    everyday: {
      dailyLimit: (10n * UNIT).toString(),
      used: (7n * UNIT).toString(),
      atMs: NOW - 3_600_000,
      usedNow: (7n * UNIT).toString(),
      left: (3n * UNIT).toString(),
      fullAtMs: NOW + 16 * 3_600_000,
    },
    lastSoloStopMs: 0,
    soloStopAgainAtMs: null,
  });

  it("reads the wallet alone meeting EVERYDAY, not MONEY, with what is left today", async () => {
    get.mockResolvedValue(answer(false));
    expect(await readWalletRules(WALLET)).toEqual({
      locked: false,
      moneyAlone: false,
      everydayAlone: true,
      dailyLeft: 3n * UNIT,
      waiting: false,
      members: [WALLET, HELPER],
    });
  });

  it("reads a live lock", async () => {
    get.mockResolvedValue(answer(true));
    const facts = await readWalletRules(WALLET);
    expect(facts !== null && facts !== "unknown" && facts.locked).toBe(true);
  });

  it("gives null for a wallet without rules (404)", async () => {
    get.mockResolvedValue(null);
    expect(await readWalletRules(WALLET)).toBeNull();
  });
});

describe("GET /v1/sponsors/for/{address}", () => {
  // sponsors.rs allowance_json, then covers and the slots; expiresAt and
  // the caps as strings.
  const allowance = (addressSlot: number | null) => ({
    allowanceId: `0x5a${"0c".repeat(31)}`,
    sponsor: "0x2d6a9f3b8e1c7d5a4f0e9b2c6d8a1f3e5b7c9d04",
    beneficiaries: [{ kind: "address", value: WALLET }],
    ops: [{ code: "0x0901", name: "BALANCE_TRANSFER" }],
    perActionCap: UNIT.toString(),
    perBeneficiaryCap: (5n * UNIT).toString(),
    totalCap: (5n * UNIT).toString(),
    perBeneficiaryDayCap: UNIT.toString(),
    perBeneficiaryDayFailCap: UNIT.toString(),
    flags: 1,
    expiresAt: String(NOW + 20 * DAY),
    left: (5n * UNIT).toString(),
    uses: [],
    covers: ["0x0901"],
    addressSlot,
    identitySlot: addressSlot === null ? 0 : null,
  });

  it("reads a string expiry as a time, the address slot, and a sponsorship that pays failures", async () => {
    get.mockResolvedValue({
      address: WALLET,
      identity: null,
      allowances: [allowance(0), allowance(null)],
      complete: true,
      asOf: 1205,
    });
    const covers = await readCovers(WALLET);
    expect(covers).toEqual([
      {
        allowanceId: `0x5a${"0c".repeat(31)}`,
        sponsor: "0x2d6a9f3b8e1c7d5a4f0e9b2c6d8a1f3e5b7c9d04",
        covers: ["0x0901"],
        address: true,
        left: 5n * UNIT,
        expiresAt: NOW + 20 * DAY,
        paysFailures: true,
      },
      expect.objectContaining({ address: false }),
    ]);
  });
});
