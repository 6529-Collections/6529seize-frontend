import type { Page, Route } from "@playwright/test";
import type { Hex } from "viem";

import { toHex } from "@/lib/chain/codec/ce";
import { encodeUnsignedTx, txHeader, txIdOf } from "@/lib/chain/codec/envelope";
import { BALANCE_TRANSFER, PENDING_CLAIM } from "@/lib/chain/codec/ops";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";

/**
 * The Transactions sandbox's 6529 chain gateway, answered in the browser.
 * "northlight" holds the signed-in wallet and one more, with transfers
 * waiting to be claimed and a sponsorship that pays its transfers' fees;
 * "quietharbor" has two wallets; one wallet is locked and one has rules
 * with a daily limit. Drafts are built here as the node builds them, so
 * the page's whole-draft check runs against real bytes. Every handle,
 * wallet and id is made up.
 */

export const TX_GATEWAY = "http://localhost:4397";
export const TX_NETWORK: Hex = `0x${"0".repeat(60)}6529`;
const CORS = { "access-control-allow-origin": "*" };
const ZERO32: Hex = `0x${"00".repeat(32)}`;
const CURRENCY: Hex = `0x${"c6".repeat(32)}`;
const ONE = 10n ** 18n;
const DAY = 86_400_000;
/** The node's fee per unit of work, in base units. */
const BASE_FEE = 10_000_000_000n;
const TRANSFER_WORK = 60_000n;
/** Rule version 11's claim work: held_claim_start and held_claim_item. */
const CLAIM_START_WORK = 27_300n;
const CLAIM_ITEM_WORK = 23_200n;
const RULE_VERSION = 11;

export const units = (whole: string): string => {
  const [int = "0", fraction = ""] = whole.split(".");
  return (
    BigInt(int) * ONE +
    BigInt(fraction.padEnd(18, "0").slice(0, 18))
  ).toString();
};

export const NORTHLIGHT = {
  handle: "northlight",
  principalId: `0x6e0f3a9c${"3a9c".repeat(14)}` as Hex,
  second: "0xa1c47b3e9d2f0c8a6b5e4d3c2b1a0f9e8d7c9f02" as Hex,
} as const;

const QUIET_WALLETS: readonly [Hex, Hex] = [
  "0x9d41e6a2b8c3f7d5e9a1b4c6d8e2f3a5b7c9e0d3",
  "0x47c0b9e8d7f6a5b4c3d2e1f0a9b8c7d6e5f4a3c8",
];

export const QUIETHARBOR = {
  handle: "quietharbor",
  principalId: `0x7a1d4e8b${"4e8b".repeat(14)}` as Hex,
  wallets: QUIET_WALLETS,
} as const;

/** An address that has never signed on the chain. */
export const NEW_ADDRESS = "0x3c9e2d8f1a7b6c5d4e3f2a1b0c9d8e7f6a5b71d4" as Hex;
/** An address with as many transfers waiting as the chain holds. */
export const FULL_ADDRESS = "0x5b0e7d1c9a8f6e4d2c0b9a7f5e3d1c8b6a4f2e09" as Hex;
const SPONSOR = "0x2d6a9f3b8e1c7d5a4f0e9b2c6d8a1f3e5b7c9d04" as Hex;
const ALLOWANCE: Hex = `0x5a${"0c".repeat(31)}`;
const SENDERS = [
  QUIETHARBOR.wallets[0],
  "0x8f3e1d7c5b9a2e4f6d0c8b1a3e5f7d9c2b4a6e18",
] as const;

export interface TxGatewayState {
  /** The signed-in wallet, northlight's primary. */
  readonly me: Hex;
  /** northlight's second wallet's rules: none, a lock, or a daily limit. */
  second: "none" | "locked" | "rules";
  /** Whether the chain holds transfers now. */
  holdsNow: boolean;
  /** Whether transfers wait for the signed-in wallet. */
  waiting: boolean;
  /** Whether a sponsorship covers the signed-in wallet's transfers. */
  sponsored: boolean;
  /** Whether the chain lists PENDING_CLAIM. */
  claimListed: boolean;
  /** Drafts and submits the page sent, and the drafts answered. */
  readonly drafts: Record<string, unknown>[];
  readonly answered: { txId: Hex; unsigned: Hex; opType: number }[];
  readonly submits: { unsigned: Hex; signatures: unknown[] }[];
  /** While set, drafts wait for it before they are answered. */
  hold: Promise<void> | null;
  /** How the gateway answers a transaction read: its status. */
  txStatus: "pending" | "in_block" | "final";
}

export const txGatewayState = (me: string): TxGatewayState => ({
  me: me.toLowerCase() as Hex,
  second: "none",
  holdsNow: true,
  waiting: true,
  sponsored: false,
  claimListed: true,
  drafts: [],
  answered: [],
  submits: [],
  hold: null,
  txStatus: "final",
});

const OPS = [
  "BALANCE_TRANSFER",
  "PENDING_CLAIM",
  "ESCROW_CREATE",
  "ESCROW_RELEASE",
  "FEE_SPONSOR_SET",
  "FEE_SPONSOR_REVOKE",
  "NONCE_SKIP",
  "IDENTITY_CREATE",
  "HANDLE_CLAIM",
  "PROFILE_REPLACE",
  "IDENTITY_JOIN",
  "IDENTITY_REMOVE",
  "DELEGATION_SET",
  "PROFILE_STATEMENT_SET",
  "IDENTITY_MERGE",
  "HANDLE_RELEASE",
  "DELEGATION_RENOUNCE",
  "RATING_SET",
  "VOTE_SET",
  "SUBMISSION_CREATE",
  "SETTLEMENT_REQUEST",
  "PTDH_GRANT",
  "PTDH_REVOKE",
  "PTDH_RATE",
  "VALIDATOR_ENROLL",
  "VALIDATOR_SEAT_SET",
  "VALIDATOR_EXIT",
  "WALLET_LOCK",
  "POLICY_SET",
  "SHARED_CREATE",
  "RECOVERY_START",
  "NFT_TRANSFER",
  "RECEIPT_ACCEPT",
  "WORK_CREATE",
  "NFT_MINT",
  "ORDER_CREATE",
  "ORDER_FILL",
  "CHANNEL_OPEN",
  "PROVIDER_REGISTER",
  "MODEL_REGISTER",
];

const identity = (
  principalId: Hex,
  handle: string,
  wallets: readonly Hex[],
  extra = {}
) => ({
  principalId,
  kind: "identity",
  status: "active",
  handle,
  anchor: wallets[0],
  primary: wallets[0],
  wallets,
  profile: null,
  ...extra,
});

const answer = (
  route: Route,
  data: unknown,
  extra: Record<string, unknown> = {}
) => route.fulfill({ headers: CORS, json: { data, ...extra } });
const notFound = (route: Route) =>
  route.fulfill({
    status: 404,
    headers: CORS,
    json: { error: { code: "not_found" } },
  });

const word = (address: string): Hex =>
  `0x${"00".repeat(12)}${address.slice(2).toLowerCase()}`;

/** A held item id: `0x0905` and the item's number. */
const pendingId = (n: number): Hex =>
  `0x0905${n.toString(16).padStart(60, "0")}`;

function heldRead(state: TxGatewayState, address: string, now: number) {
  const me = address === state.me;
  const waiting =
    me && state.waiting
      ? [
          { amount: "25", sender: SENDERS[0], days: 3 },
          { amount: "7.5", sender: SENDERS[1], days: 11 },
          { amount: "140", sender: word(QUIETHARBOR.wallets[1]), days: 26 },
        ].map((item, i) => ({
          pendingId: pendingId(i + 1),
          sender: item.sender,
          amount: units(item.amount),
          expiresAt: now + item.days * DAY,
          sentAt: now - (30 - item.days) * DAY,
          txId: `0x${(i + 1).toString(16).padStart(64, "e")}`,
        }))
      : [];
  return {
    address,
    usedChain:
      me ||
      address === NORTHLIGHT.second ||
      QUIETHARBOR.wallets.includes(address as Hex),
    holdsNow: state.holdsNow,
    waitingForYou: waiting,
    yourWaitingSends: [],
    counts: {
      asSender: 0,
      asRecipient: address === FULL_ADDRESS ? 64 : waiting.length,
      limit: 64,
      recipientLimit: 64,
    },
    complete: true,
    minPendingAmount: units("1"),
    pendingExpiryMs: 30 * DAY,
    claimMaxItems: 16,
  };
}

function walletRead(state: TxGatewayState, address: string) {
  if (address !== NORTHLIGHT.second || state.second === "none") {
    return null;
  }
  return {
    policy: {
      members: [{ address: NORTHLIGHT.second }],
      nodes: [{ class: 1, op: 1, arg: "0x00" }],
    },
    lock: state.second === "locked" ? { live: true } : null,
    everyday:
      state.second === "rules"
        ? { dailyLimit: units("10"), left: units("3") }
        : null,
    pending: null,
  };
}

const BALANCES = (state: TxGatewayState): Record<string, string> => ({
  [state.me]: units("120.5"),
  [NORTHLIGHT.second]: units("40"),
});

/** A header as the node writes it (chain-api draft.rs): u64 and up as strings. */
function nodeHeader(
  request: Record<string, unknown>,
  work: bigint,
  now: number
) {
  const sponsored = request["feeMode"] === 1;
  const worst = work * BASE_FEE;
  return {
    ruleVersion: RULE_VERSION,
    principal: ZERO32,
    keyType: 1,
    keyId: word(String(request["signer"])),
    authRef: ZERO32,
    nonceLane: Number(request["nonceLane"] ?? 0),
    nonce: String(request["nonce"] ?? "7"),
    notBefore: String(now - 60_000),
    expiresAt: String(now + 3_600_000),
    ethRefNumber: "0",
    ethRefHash: ZERO32,
    feeMode: sponsored ? 1 : 3,
    sponsorRef: sponsored
      ? String(request["sponsorRef"]).toLowerCase()
      : ZERO32,
    maxFee: ((worst * 9n) / 4n).toString(),
    maxWork: work.toString(),
    tipPerRU: "0",
  };
}

const big = (value: unknown) => BigInt(String(value));

/** The draft the node would answer for `request`. */
export function nodeDraft(request: Record<string, unknown>, now: number) {
  const transfer = request["opType"] === "BALANCE_TRANSFER";
  const primary = transfer ? "BalanceTransfer" : "PendingClaim";
  const askBody = (request["body"] ?? {}) as Record<string, unknown>;
  const ids = transfer ? [] : (askBody["pendingIds"] as Hex[]);
  const work = transfer
    ? TRANSFER_WORK
    : CLAIM_START_WORK + CLAIM_ITEM_WORK * BigInt(ids.length);
  const header = nodeHeader(request, work, now);
  const body = transfer
    ? {
        assetId: String(askBody["assetId"]).toLowerCase(),
        amount: String(askBody["amount"]),
        recipientKind: Number(askBody["recipientKind"]),
        recipient: String(askBody["recipient"]).toLowerCase(),
        memo: (askBody["memo"] as string | null) ?? ZERO32,
      }
    : { pendingIds: ids.map((id) => id.toLowerCase()) };
  const op = transfer ? BALANCE_TRANSFER : PENDING_CLAIM;
  const tx = {
    networkId: TX_NETWORK,
    header: txHeader({
      ruleVersion: header.ruleVersion,
      principal: header.principal,
      keyType: header.keyType,
      keyId: header.keyId,
      authRef: header.authRef,
      nonceLane: header.nonceLane,
      nonce: big(header.nonce),
      notBefore: big(header.notBefore),
      expiresAt: big(header.expiresAt),
      ethRefNumber: 0n,
      ethRefHash: header.ethRefHash,
      feeMode: header.feeMode,
      sponsorRef: header.sponsorRef as Hex,
      maxFee: big(header.maxFee),
      maxWork: big(header.maxWork),
      tipPerRU: 0n,
    }),
    op,
    body: transfer
      ? {
          assetId: body["assetId"] as Hex,
          amount: big(body["amount"]),
          recipientKind: Number(body["recipientKind"]),
          recipient: body["recipient"] as Hex,
          memo: body["memo"] as Hex,
        }
      : { pendingIds: ids.map((id) => id.toLowerCase() as Hex) },
  } as Parameters<typeof txIdOf>[0];
  const sponsored = header.feeMode === 1;
  return {
    txId: txIdOf(tx),
    opType: transfer ? 0x0901 : 0x0903,
    opName: request["opType"],
    opVersion: 1,
    typedData: {
      domain: { name: "6529 Network", version: "1", salt: TX_NETWORK },
      primaryType: primary,
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "salt", type: "bytes32" },
        ],
        ...pinnedTypes(primary),
      },
      message: { header, body },
    },
    unsigned: toHex(encodeUnsignedTx(tx)),
    envelope: { networkId: TX_NETWORK, header },
    signatures: [
      { role: 0, keyType: 1, signer: String(request["signer"]).toLowerCase() },
    ],
    fee: {
      maxWork: header.maxWork,
      worst: (work * BASE_FEE).toString(),
      maxFee: header.maxFee,
      sizeBytes: transfer ? 263 : 200 + 32 * ids.length,
    },
    feePayer: sponsored
      ? {
          kind: "sponsor",
          mode: 1,
          account: word(SPONSOR),
          allowanceId: ALLOWANCE,
          paysFailure: true,
          failurePayer: word(SPONSOR),
        }
      : { kind: "wallet", account: word(String(request["signer"])) },
  };
}

/** Answers every gateway read and write the Transactions pages make. */
export async function answerTxGateway(page: Page, state: TxGatewayState) {
  const north = () =>
    identity(NORTHLIGHT.principalId, NORTHLIGHT.handle, [
      state.me,
      NORTHLIGHT.second,
    ]);
  const quiet = identity(
    QUIETHARBOR.principalId,
    QUIETHARBOR.handle,
    QUIETHARBOR.wallets,
    {
      primarySource: "anchor",
    }
  );
  await page.route(`${TX_GATEWAY}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.toLowerCase();
    const now = Date.now();
    if (request.method() === "OPTIONS") {
      return route.fulfill({
        headers: {
          ...CORS,
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "GET, POST",
        },
      });
    }
    if (path === "/v1/status") {
      return answer(route, {
        head: { network: TX_NETWORK, height: 1205 },
        finalized: { network: TX_NETWORK, height: 1203 },
        ruleVersion: RULE_VERSION,
      });
    }
    if (path === "/v1/ops") {
      return answer(route, {
        ruleVersion: RULE_VERSION,
        maxValidityMs: DAY,
        currencyAsset: CURRENCY,
        ops: OPS.filter(
          (name) => state.claimListed || name !== "PENDING_CLAIM"
        ).map((name) => ({
          name,
        })),
      });
    }
    const byWallet = /^\/v1\/identities\/by-wallet\/(0x[0-9a-f]{40})$/.exec(
      path
    );
    if (byWallet) {
      const w = byWallet[1] as Hex;
      if (w === state.me || w === NORTHLIGHT.second)
        return answer(route, north());
      if (QUIETHARBOR.wallets.includes(w)) return answer(route, quiet);
      return notFound(route);
    }
    const byHandle = /^\/v1\/identities\/by-handle\/([a-z0-9_]+)$/.exec(path);
    if (byHandle) {
      if (byHandle[1] === NORTHLIGHT.handle) return answer(route, north());
      if (byHandle[1] === QUIETHARBOR.handle) return answer(route, quiet);
      return notFound(route);
    }
    const byId = /^\/v1\/identities\/(0x[0-9a-f]{64})$/.exec(path);
    if (byId) {
      if (byId[1] === NORTHLIGHT.principalId.toLowerCase())
        return answer(route, north());
      if (byId[1] === QUIETHARBOR.principalId.toLowerCase())
        return answer(route, quiet);
      return notFound(route);
    }
    const held = /^\/v1\/held\/(0x[0-9a-f]{40})$/.exec(path);
    if (held) {
      return answer(route, heldRead(state, held[1] as string, now));
    }
    const wallet = /^\/v1\/wallets\/(0x[0-9a-f]{40})$/.exec(path);
    if (wallet) {
      const read = walletRead(state, wallet[1] as string);
      return read === null ? notFound(route) : answer(route, read);
    }
    const sponsors = /^\/v1\/sponsors\/for\/(0x[0-9a-f]{40})$/.exec(path);
    if (sponsors) {
      return answer(route, {
        allowances:
          state.sponsored && sponsors[1] === state.me
            ? [
                {
                  allowanceId: ALLOWANCE,
                  sponsor: SPONSOR,
                  covers: ["0x0901"],
                  addressSlot: 0,
                  left: units("5"),
                  expiresAt: now + 20 * DAY,
                  flags: 1,
                },
              ]
            : [],
      });
    }
    const balance = /^\/v1\/state\/0x090102([0-9a-f]{64})([0-9a-f]{64})$/.exec(
      path
    );
    if (balance) {
      const holder = `0x${(balance[1] as string).slice(24)}`;
      const amount =
        `0x${balance[2]}` === CURRENCY ? BALANCES(state)[holder] : undefined;
      return answer(route, {
        key: path.slice(10),
        valueFields: amount ? { amount } : null,
      });
    }
    if (path === "/v1/draft" && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.drafts.push(body);
      if (state.hold !== null) {
        await state.hold;
      }
      const draft = nodeDraft(body, Date.now());
      state.answered.push({
        txId: draft.txId,
        unsigned: draft.unsigned,
        opType: body["opType"] === "BALANCE_TRANSFER" ? 0x0901 : 0x0903,
      });
      return answer(route, draft);
    }
    if (path === "/v1/submit" && request.method() === "POST") {
      const body = request.postDataJSON() as {
        unsigned: Hex;
        signatures: unknown[];
      };
      state.submits.push(body);
      return answer(route, { txId: null, accepted: true });
    }
    const tx = /^\/v1\/tx\/(0x[0-9a-f]{64})$/.exec(path);
    if (tx) {
      return answer(
        route,
        {
          status: state.txStatus,
          height: state.txStatus === "pending" ? null : 1204,
          final: state.txStatus === "final",
          ...(state.txStatus === "pending"
            ? {}
            : {
                opType: state.answered.find((a) => a.txId === tx[1])?.opType,
                result: {
                  code: "0x0000",
                  name: "OK",
                  detail: 0,
                  feePaid: "600000000000000",
                  ruUsed: 60_000,
                },
              }),
        },
        {
          read: {
            headHeight: 1205,
            finalizedHeight: state.txStatus === "final" ? 1204 : 1203,
          },
        }
      );
    }
    return notFound(route);
  });
}
