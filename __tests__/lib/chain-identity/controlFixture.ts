import type { Hex } from "viem";
import type {
  ChainControlChange,
  ChainDraft,
  ChainIdentityControl,
  ChainLapsedControlChange,
} from "@/lib/chain-identity/gateway";
import { digestOf } from "@/lib/chain-identity/operation";
import {
  IDENTITY_WALLET,
  JOIN_NETWORK,
  JOIN_PRINCIPAL,
  JOINING_WALLET,
} from "./joinFixture";

/** Another long-standing wallet of the identity. */
export const OTHER_WALLET: Hex = "0x00000000000000000000000000000000000000cc";
export const CHANGE_ID: Hex = `0x${"c4".repeat(32)}`;
const DAY = 86_400_000;
/** 14 December 2026, 21:05 UTC: the change applies from 15 December. */
export const DUE_MS = Date.UTC(2026, 11, 14, 21, 5);

/** A join of the new wallet, started by the other wallet, waiting. */
export const waitingChange = (
  change: Partial<ChainControlChange> = {}
): ChainControlChange => ({
  changeId: CHANGE_ID,
  kind: "join",
  proposer: OTHER_WALLET,
  wallet: JOINING_WALLET,
  policyMembers: null,
  dueMs: DUE_MS,
  ...change,
});

export const lapsedChange = (
  change: Partial<ChainLapsedControlChange> = {}
): ChainLapsedControlChange => ({
  ...waitingChange({ changeId: `0x${"c5".repeat(32)}` }),
  lapsedMs: DUE_MS + DAY,
  reason: "wallet joined an identity",
  reasonCode: 4,
  ...change,
});

/**
 * `GET /v1/identities/{p}/control` as the gateway answers it: by default
 * the rule decides, and this wallet and one other are long-standing.
 */
export const controlRead = (
  read: Partial<ChainIdentityControl> = {}
): ChainIdentityControl => ({
  principalId: JOIN_PRINCIPAL,
  controlRule: true,
  decides: true,
  policyInForce: false,
  tdhDay: 20_794,
  wallets: [
    { wallet: IDENTITY_WALLET, standing: "senior" },
    { wallet: OTHER_WALLET, standing: "senior" },
  ],
  seniors: 2,
  atOnceSigners: 2,
  memberChangeDelayMs: 7 * DAY,
  pending: [],
  lapsed: [],
  ...read,
});

const word = (address: Hex): Hex => `0x${"00".repeat(12)}${address.slice(2)}`;

/**
 * A one-wallet draft as the gateway answers it, signed by this wallet for
 * the identity: by default POLICY_CANCEL kind 4 of `CHANGE_ID`.
 */
export function cancelDraft(
  options: {
    readonly opType?: number;
    readonly primaryType?: string;
    readonly body?: Readonly<Record<string, unknown>>;
    readonly signatures?: ChainDraft["signatures"];
    readonly expiresAt?: string;
  } = {}
): ChainDraft {
  const header = {
    ruleVersion: 11,
    principal: JOIN_PRINCIPAL,
    keyType: 1,
    keyId: word(IDENTITY_WALLET),
    authRef: `0x${"00".repeat(32)}`,
    nonceLane: 0,
    nonce: "4",
    notBefore: "1796600000000",
    expiresAt: options.expiresAt ?? "1796603600000",
    ethRefNumber: "0",
    ethRefHash: `0x${"00".repeat(32)}`,
    feeMode: 3,
    sponsorRef: `0x${"00".repeat(32)}`,
    maxFee: "2000000000000000",
    maxWork: "150000",
    tipPerRU: "0",
  };
  const typedData = {
    domain: { name: "6529 Network", version: "1", salt: JOIN_NETWORK },
    primaryType: options.primaryType ?? "PolicyCancel",
    types: {},
    message: {
      header,
      body: options.body ?? { kind: 4, proposalId: CHANGE_ID },
    },
  };
  return {
    txId: digestOf(typedData),
    opType: options.opType ?? 0x010b,
    opName: "POLICY_CANCEL",
    opVersion: 1,
    typedData,
    unsigned: "0x4002",
    envelope: { networkId: JOIN_NETWORK, header },
    signatures: options.signatures ?? [
      { role: 0, keyType: 1, signer: IDENTITY_WALLET },
    ],
    fee: {
      maxWork: "150000",
      worst: "1000000000000000",
      maxFee: "2000000000000000",
      sizeBytes: 220,
    },
  };
}
