import type { Page, Route } from "@playwright/test";
import type { Hex } from "viem";

import { toHex, zeroValue } from "@/lib/chain/codec/ce";
import { encodeUnsignedTx, txHeader, txIdOf } from "@/lib/chain/codec/envelope";
import { ASSET_BURN, NFT_BURN } from "@/lib/chain/codec/families/assets";
import {
  BALANCE_TRANSFER,
  PENDING_CLAIM,
  type OperationSchema,
} from "@/lib/chain/codec/ops";
import type { CeType, StructType } from "@/lib/chain/codec/schema";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";

import { CHAIN_OPS } from "./chainOps";

/**
 * The Transactions sandbox's 6529 chain gateway, answered in the browser.
 * "northlight" holds the signed-in wallet and one more, with transfers
 * waiting to be claimed and a sponsorship that pays its transfers' fees;
 * "quietharbor" has two wallets; one wallet is locked and one has rules
 * with a daily limit. The signed-in wallet also holds tokens identities
 * made and NFTs of three works. Drafts are built here as the node builds
 * them, so the page's whole-draft check runs against real bytes. Every
 * handle, wallet and id is made up.
 *
 * Each answer has the shape the 6529 validator's gateway gives at release
 * 0.31.10 (crates/chain-api/src/api_mode: routes.rs, draft.rs, held.rs,
 * wallets.rs, sponsors.rs, reads.rs, json.rs; a wallet's tokens and NFTs
 * are reads.rs wallet_assets and holdings): the same fields with the same
 * types, u64 and up as strings where the route writes them so, and the
 * read stamp on every answer. The rule version and the fee figures are the
 * ones that release serves:
 *
 * - ruleVersion 16: crates/chain-node/release/schedule.json, rule version
 *   16 from 2026-12-11.
 * - 1.6e12 a byte and 1.6e10 an RU: the fee floors rule version 5 set
 *   (chain-tx rules.rs RULE_V5_FEE_RESOURCES), which no later entry
 *   changes; an idle chain's base fees are its floors.
 * - A transfer signed with keyType 1: 342 bytes (chain-api fees.rs
 *   TRANSFER_BYTES) and step 9's bound of 224,600 RU under held transfers
 *   (fees.rs under_held_transfers_a_drafts_max_work_counts_the_held_credit);
 *   rule versions 10 to 16 keep row 9's price table (chain-tx versions.rs).
 * - A claim of n items: held_claim_start's 27,300 and held_claim_item's
 *   23,200 each (chain-tx work.rs, row 6's table), keyType 1's sigWork
 *   90,000 (work.rs SECP256K1_SIG_WORK), and the envelope's 236 state bytes
 *   and the claim handler's 564 at 50 RU a byte (work.rs
 *   ENVELOPE_STATE_BYTES, CLAIM_HANDLER_STATE_BYTES): 157,300 + 23,200 n.
 *   The same parts give the transfer's 224,600: 55,300 + 24,600 opWork,
 *   90,000, and (236 + 858) x 50.
 * - A burn, which principal zero signs: its opWork, which holds that
 *   envelope and every read its handler makes (chain-tx work/asset.rs
 *   ASSET_BURN 32,800, work/nft.rs NFT_BURN 43,900), keyType 1's 90,000,
 *   and the envelope's 236 state bytes at 50, the handler writing none
 *   (work.rs handler_bound_bytes_under): 134,600 and 145,700.
 * - Fee mode 1 adds three reads at 3,700 and a SponsorUse record's 156
 *   bytes at 50: 18,900 (chain-exec fees/sponsor.rs bound, chain-tx
 *   work/sponsor.rs).
 * - A draft's maxWork is that bound plus 150,000 (draft.rs
 *   DRAFT_WORK_MARGIN), its worst case is its bytes and maxWork at the
 *   floors, and its maxFee is 9/4 of that (node-api transfer_most).
 * - What a block charges, on the transaction's record: its bytes and the
 *   bound less its state bytes, at the same floors. This is the sandbox's
 *   own stand-in; the chain charges the work it measured.
 */

export const TX_GATEWAY = "http://localhost:4397";
export const TX_NETWORK: Hex = `0x${"0".repeat(60)}6529`;
const CORS = { "access-control-allow-origin": "*" };
const ZERO32: Hex = `0x${"00".repeat(32)}`;
const CURRENCY: Hex = `0x${"c6".repeat(32)}`;
const ONE = 10n ** 18n;
const DAY = 86_400_000;
const RULE_VERSION = 16;
const BYTE_FEE = 1_600_000_000_000n;
const RU_FEE = 16_000_000_000n;
const TRANSFER_BYTES = 342;
const TRANSFER_USED = 55_300n + 24_600n + 90_000n;
const TRANSFER_STATE = (236n + 858n) * 50n;
const CLAIM_START_USED = 27_300n + 90_000n;
const CLAIM_ITEM_USED = 23_200n;
const CLAIM_STATE = (236n + 564n) * 50n;
const BURN_STATE = 236n * 50n;
const ASSET_BURN_USED = 32_800n + 90_000n;
const NFT_BURN_USED = 43_900n + 90_000n;
const SPONSOR_MODE_1 = 3n * 3_700n + 156n * 50n;
const DRAFT_WORK_MARGIN = 150_000n;
const HEAD = 1205;
const FINALIZED = 1203;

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

/** One row of GET /v1/assets/by-wallet (reads.rs wallet_assets). */
export interface HeldTokenRow {
  readonly assetId: Hex;
  /** Base units. */
  readonly amount: string;
  readonly kind: number;
  readonly kindName: string;
  readonly symbol: string;
  readonly decimals: number;
}

const created = (
  assetId: Hex,
  symbol: string,
  amount: string,
  decimals: number
): HeldTokenRow => ({
  assetId,
  amount,
  kind: 2,
  kindName: "created",
  symbol,
  decimals,
});

/**
 * Tokens identities made that the signed-in wallet holds, by asset ID:
 * EMBER and MOSS with no decimal places, TIDE with two (1,234.5). The
 * wallet's $fake6529 is read from its Balance record, so its row is left
 * out here.
 */
export const HELD_TOKENS: readonly HeldTokenRow[] = [
  created(`0x1e7a${"52c9".repeat(15)}`, "EMBER", "12", 0),
  created(`0x4d2e${"8a1c".repeat(15)}`, "MOSS", "250", 0),
  created(`0x9b1c${"5e7a".repeat(15)}`, "TIDE", "123450", 2),
];

/** One row of GET /v1/holdings/by-wallet (reads.rs holdings). */
export interface HoldingRow {
  readonly workId: Hex;
  readonly classIndex: number;
  readonly numbered: boolean;
  readonly quantity: string;
  /** In a listing: these can't move or burn. */
  readonly locked: string;
  readonly granted: string;
  readonly primaryQty: string;
  readonly openReceipts: number;
  readonly avgAcquiredMs: number;
}

/** The works the signed-in wallet holds NFTs of. */
export const WORKS = {
  lantern: `0x2f6d${"a3c8".repeat(15)}` as Hex,
  harbor: `0x7c3b${"91e4".repeat(15)}` as Hex,
  listed: `0xb84e${"5d17".repeat(15)}` as Hex,
} as const;

const holding = (
  workId: Hex,
  classIndex: number,
  quantity: number,
  over: Partial<HoldingRow> = {}
): HoldingRow => ({
  workId,
  classIndex,
  numbered: false,
  quantity: String(quantity),
  locked: "0",
  granted: "0",
  primaryQty: String(quantity),
  openReceipts: 0,
  avgAcquiredMs: Date.UTC(2026, 10, 20, 15, 30),
  ...over,
});

/**
 * The signed-in wallet's NFTs: 5 of the lantern work's class 1; 7 of its
 * class 2, 3 of them in a listing; 2 numbered ones of the harbor work's
 * class 1; and 4 of the listed work's class 3, all in a listing.
 */
export const HELD_NFTS: readonly HoldingRow[] = [
  holding(WORKS.lantern, 1, 5),
  holding(WORKS.lantern, 2, 7, { locked: "3" }),
  holding(WORKS.harbor, 1, 2, { numbered: true }),
  holding(WORKS.listed, 3, 4, { locked: "4" }),
];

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
  feeAsset?: Hex;
  /** Drafts and submits the page sent, and the drafts answered. */
  readonly drafts: Record<string, unknown>[];
  readonly answered: {
    txId: Hex;
    unsigned: Hex;
    opType: number;
    /** What a block charges for it: its work used at the floors. */
    ruUsed: number;
    feePaid: string;
  }[];
  readonly submits: { unsigned: Hex; signatures: unknown[] }[];
  /** While set, drafts wait for it before they are answered. */
  hold: Promise<void> | null;
  /** How the gateway answers a transaction read: its status. */
  txStatus: "pending" | "in_block" | "final";
  /** Transactions of other kinds the chain holds, by id. */
  readonly ops: Map<string, ChainOpRead>;
  /** The tokens the signed-in wallet holds, by asset ID. */
  tokens: readonly HeldTokenRow[];
  /** The NFTs it holds, a row a class of a work, in key order. */
  nfts: readonly HoldingRow[];
  /**
   * Holding records one holdings page reads at most, standing in for the
   * node's 10,000 (reads.rs HOLDINGS_SCANNED): a smaller figure makes the
   * page read the wallet's NFTs a page at a time.
   */
  holdingsScan: number;
}

/**
 * A transaction of another kind as GET /v1/tx/{id} reads it: its status
 * and result, and the node's own row of it (what was signed, by whom,
 * for which identity, its fee and block), as release 0.31.13 writes the
 * row; null where the node gives none.
 */
export interface ChainOpRead {
  readonly status: "in_block" | "final" | "failed";
  readonly opType: number;
  readonly result: { readonly code: string; readonly name: string };
  readonly feePaid: string;
  readonly row: Readonly<Record<string, unknown>> | null;
  /** Whether its block is final; by default, once it is out of in_block. */
  readonly final?: boolean;
}

/** The read of an op the chain holds, with the node's row of it. */
export function chainOpRead(input: {
  readonly txId: Hex;
  readonly name: string;
  readonly opType: number;
  readonly op: Record<string, unknown>;
  /** The wallet that signed it; null for a validator's key. */
  readonly signer: Hex | null;
  readonly principal: Hex | null;
  readonly status: ChainOpRead["status"];
  readonly refused?: {
    readonly code: string;
    readonly name: string;
    readonly words: string;
  };
  readonly feePaid: string;
  readonly final?: boolean;
  /** Its body's version, 1 by default, and the case of a variant body. */
  readonly opVersion?: number;
  readonly variant?: Readonly<Record<string, unknown>> | null;
}): ChainOpRead {
  const { refused } = input;
  const height = 1204;
  const final = input.final ?? input.status !== "in_block";
  return {
    final,
    status: input.status,
    opType: input.opType,
    result: refused ?? { code: "0x0000", name: "OK" },
    feePaid: input.feePaid,
    row: {
      id: input.txId,
      kind: "op",
      name: input.name,
      opType: input.opType,
      opVersion: input.opVersion ?? 1,
      variant: input.variant ?? null,
      op: input.op,
      signer: {
        keyType: input.signer === null ? 2 : 1,
        keyId:
          input.signer === null
            ? `0x${"5e".repeat(32)}`
            : `0x${"00".repeat(12)}${input.signer.slice(2)}`,
        address: input.signer,
      },
      principal: input.principal,
      from: input.signer,
      to: null,
      amount: null,
      asset: null,
      fee: input.feePaid,
      maxFee: (BigInt(input.feePaid) * 3n).toString(),
      nonce: "7",
      result: {
        ok: refused === undefined,
        code: refused?.code ?? "0x0000",
        detail: 0,
        words: refused?.words ?? null,
      },
      state: input.status,
      block: {
        height,
        root: `0x${height.toString(16).padStart(64, "b")}`,
        time: String(Date.UTC(2026, 11, 12, 9, 41)),
        position: 1,
        of: 3,
        final,
        safe: true,
      },
      via: [],
    },
  };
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
  ops: new Map(),
  tokens: HELD_TOKENS,
  nfts: HELD_NFTS,
  holdingsScan: 10_000,
});

/**
 * The operations GET /v1/ops lists, as ops_json writes each: every one the
 * registry has a primary type for (the validator messages have none), at
 * opVersion 1. principalZero is the rule set's own list, which no screen
 * here reads; false throughout.
 */
export const LISTED_OPS = CHAIN_OPS.filter((op) => op.listed);

/** GET /v1/ops at rule version 16, with or without PENDING_CLAIM. */
function opsAnswer(claimListed: boolean, currencyAsset: Hex = CURRENCY) {
  return {
    ruleVersion: RULE_VERSION,
    currencyAsset,
    rejoinWaitMs: DAY,
    maxValidityMs: DAY,
    assetCreateFee: "0",
    nft: {
      collectionCreateFee: "0",
      workCreateFee: "0",
      maxWorkCreators: 16,
      maxWorkClasses: 16,
      maxSplitRecipients: 16,
      maxMintRecipients: 16,
      maxMintUnits: 16,
      maxRoyaltyBps: 10_000,
      draftLifeMs: 30 * DAY,
      heldSends: true,
      receiptExpiryMs: 30 * DAY,
      maxReceiptsPerRecipient: 64,
      maxReceiptsPerSender: 64,
    },
    policyDelayMs: String(2 * DAY),
    recoveryDelayMs: String(30 * DAY),
    policyFeePerDay: (10n * ONE).toString(),
    maxProposalMs: String(30 * DAY),
    maxApprovalsPerTx: 43,
    // ops_json's fit is null where the rule set has no shared wallets; no
    // screen here reads it.
    fit: null,
    ops: LISTED_OPS.filter(
      (op) => claimListed || op.name !== "PENDING_CLAIM"
    ).map((op) => ({
      opType: op.opType,
      opVersion: op.opVersion,
      name: op.name,
      primaryType: op.primaryType,
      body: op.body,
      variant: op.variant,
      principalZero: false,
    })),
  };
}

/**
 * An identity as reads.rs identity writes it; the fields no screen here
 * reads at their empty values.
 */
const identity = (
  principalId: Hex,
  handle: string,
  wallets: readonly Hex[]
) => ({
  principalId,
  kind: "identity",
  status: "active",
  createdHeight: 12,
  handle,
  anchor: wallets[0],
  founder: wallets[0],
  primary: wallets[0],
  primarySource: "anchor",
  wallets,
  profile: null,
  rep: { total: "0", raters: 0 },
  nic: { total: "0", raters: 0 },
  level: null,
  handleClaim: null,
  validatorSeat: null,
  seatDefault: null,
  mergedInto: null,
  merge: null,
  policy: null,
  legacyId: null,
  hasPolicy: false,
  champion: false,
  championFounder: false,
  mergedFrom: [],
});

/** A read's stamp (routes.rs stamp): the side it read and the heights now. */
const stamp = (at: "head" | "finalized", now: number) => ({
  at,
  height: at === "head" ? HEAD : FINALIZED,
  root: `0x${(at === "head" ? HEAD : FINALIZED).toString(16).padStart(64, "b")}`,
  slot: at === "head" ? 2_410 : 2_406,
  time: at === "head" ? now - 2_000 : now - 10_000,
  finalizedHeight: FINALIZED,
  headHeight: HEAD,
  network: TX_NETWORK,
});

const answer = (
  route: Route,
  data: unknown,
  read: Record<string, unknown> = stamp("head", Date.now())
) => route.fulfill({ headers: CORS, json: { read, data } });
const notFound = (route: Route, code = "not_found") =>
  route.fulfill({
    status: 404,
    headers: CORS,
    json: {
      read: stamp("head", Date.now()),
      error: { code, message: "not here" },
    },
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
          { amount: "140", sender: QUIETHARBOR.wallets[1], days: 26 },
        ].map((item, i) => ({
          // held.rs: an address sender as its 20 bytes, u64s as strings
          pendingId: pendingId(i + 1),
          amount: units(item.amount),
          expiresAt: String(now + item.days * DAY),
          sentAt: String(now - (30 - item.days) * DAY),
          txId: `0x${(i + 1).toString(16).padStart(64, "e")}`,
          sender: item.sender,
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
    pendingExpiryMs: String(30 * DAY),
    claimMaxItems: 16,
  };
}

/** The second wallet's helper: a key that co-signs its larger payments. */
const HELPER = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20" as Hex;

/**
 * northlight's second wallet's rules (wallets.rs wallet), the two-signer
 * policy that route's own test reads: it and a second key are members;
 * MONEY and POLICY need both (ALL of members 0 and 1), RECOVERY the second
 * key, EVERYDAY the wallet alone up to a daily limit of 10, with 3 left
 * under "rules" and all 10 under "locked", where a live lock stops it
 * paying alone.
 */
function walletRead(state: TxGatewayState, address: string, now: number) {
  if (address !== NORTHLIGHT.second || state.second === "none") {
    return null;
  }
  const member = (i: number, a: Hex) => ({
    index: i,
    kind: 1,
    kindName: "wallet",
    id: word(a),
    address: a,
  });
  const policy = {
    version: 2,
    members: [member(0, NORTHLIGHT.second), member(1, HELPER)],
    // the flat nodes, each class's run in order (shared.rs class and
    // node); ALL's inputs name the run's earlier nodes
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
    dailyLimit: units("10"),
    recoveryDelayDays: 30,
    soloStop: null,
  };
  const used = state.second === "rules" ? units("7") : "0";
  return {
    wallet: address,
    balance: units("40"),
    timeMs: now,
    policy,
    seq: 3,
    lock:
      state.second === "locked"
        ? {
            locker: HELPER,
            confirmed: 1,
            sinceMs: now - DAY,
            lapseAtMs: null,
            live: true,
            heldByRecovery: false,
          }
        : null,
    lockCooldown: [],
    pending: null,
    everyday: {
      dailyLimit: units("10"),
      used,
      atMs: now - 3_600_000,
      usedNow: used,
      left: state.second === "rules" ? units("3") : units("10"),
      fullAtMs: state.second === "rules" ? now + 16 * 3_600_000 : now,
    },
    lastSoloStopMs: 0,
    soloStopAgainAtMs: null,
  };
}

const BALANCES = (state: TxGatewayState): Record<string, string> => ({
  [state.me]: units("120.5"),
  [NORTHLIGHT.second]: units("40"),
});

/**
 * One page of a wallet's tokens (reads.rs wallet_assets): its rows after
 * the asset ID `after`, at most `limit`; `next` the last ID when the page
 * is full.
 */
function tokensPage(rows: readonly HeldTokenRow[], url: URL) {
  const after = url.searchParams.get("after")?.toLowerCase() ?? null;
  const limit = Math.max(1, Number(url.searchParams.get("limit") ?? 100));
  const page = rows
    .filter((row) => after === null || row.assetId > after)
    .slice(0, limit);
  return {
    data: page,
    next: page.length === limit ? (page.at(-1)?.assetId ?? null) : null,
  };
}

/**
 * A Holding record's key, as `next` writes it: the family (0x1704), the
 * work, the class and the holder's word.
 */
const holdingKey = (row: HoldingRow, holder: Hex): string =>
  `0x1704${row.workId.slice(2)}${row.classIndex.toString(16).padStart(2, "0")}${word(holder).slice(2)}`;

/**
 * One page of a wallet's NFTs (reads.rs holdings): its rows after the
 * Holding key `after`, at most `limit` of them and at most `holdingsScan`
 * read; `next` the last key read when the list stops before its end.
 */
function holdingsPage(
  state: TxGatewayState,
  holder: Hex,
  rows: readonly HoldingRow[],
  url: URL
) {
  const after = url.searchParams.get("after")?.toLowerCase() ?? null;
  const limit = Math.max(1, Number(url.searchParams.get("limit") ?? 1000));
  const left = rows
    .map((row) => ({ row, key: holdingKey(row, holder) }))
    .filter(({ key }) => after === null || key > after)
    .sort((a, b) => (a.key < b.key ? -1 : 1));
  const page = left.slice(0, Math.min(limit, state.holdingsScan));
  const next = left.length > page.length ? (page.at(-1)?.key ?? null) : null;
  return {
    count: page.length,
    more: next !== null,
    next,
    holdings: page.map(({ row }) => row),
  };
}

/**
 * A header as the typed data's message writes it (chain-api draft.rs):
 * u64 and up as strings, EIP-712's field names (tipPerRU).
 */
function nodeHeader(
  request: Record<string, unknown>,
  maxWork: bigint,
  maxFee: bigint,
  now: number
) {
  const sponsored = request["feeMode"] === 1;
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
    maxFee: maxFee.toString(),
    maxWork: maxWork.toString(),
    tipPerRU: "0",
  };
}

const big = (value: unknown) => BigInt(String(value));

/** A transaction's fee at the floors for its bytes and work. */
const atFloors = (bytes: number, work: bigint) =>
  BigInt(bytes) * BYTE_FEE + work * RU_FEE;

/**
 * An operation drafted here, with its figures (module doc): the work a
 * block uses, the work each of a claim's pendingIds adds, and its state
 * bytes at 50 RU a byte.
 */
interface Drafted {
  readonly codec: OperationSchema;
  readonly used: bigint;
  readonly item: bigint;
  readonly state: bigint;
}

/** The operations drafted here, by the name a draft request gives. */
const DRAFTED: Readonly<Record<string, Drafted>> = {
  BALANCE_TRANSFER: {
    codec: BALANCE_TRANSFER,
    used: TRANSFER_USED,
    item: 0n,
    state: TRANSFER_STATE,
  },
  PENDING_CLAIM: {
    codec: PENDING_CLAIM,
    used: CLAIM_START_USED,
    item: CLAIM_ITEM_USED,
    state: CLAIM_STATE,
  },
  ASSET_BURN: {
    codec: ASSET_BURN,
    used: ASSET_BURN_USED,
    item: 0n,
    state: BURN_STATE,
  },
  NFT_BURN: {
    codec: NFT_BURN,
    used: NFT_BURN_USED,
    item: 0n,
    state: BURN_STATE,
  },
};

/** The operation `request` names, or null where it isn't drafted here. */
function draftedOf(request: Record<string, unknown>): Drafted | null {
  const name = request["opType"];
  return typeof name === "string" && Object.hasOwn(DRAFTED, name)
    ? (DRAFTED[name] ?? null)
    : null;
}

function mustDraft(request: Record<string, unknown>): Drafted {
  const drafted = draftedOf(request);
  if (drafted === null) {
    throw new Error(`The sandbox drafts no ${String(request["opType"])}.`);
  }
  return drafted;
}

const askBodyOf = (request: Record<string, unknown>) =>
  (request["body"] ?? {}) as Record<string, unknown>;

/**
 * A draft's figures (module doc): its step 9 bound and the work a block
 * uses, by operation and fee mode.
 */
function draftWork(request: Record<string, unknown>) {
  const drafted = mustDraft(request);
  const ids = askBodyOf(request)["pendingIds"];
  const items = BigInt(Array.isArray(ids) ? ids.length : 0);
  const sponsored = request["feeMode"] === 1;
  const used = drafted.used + drafted.item * items;
  const sponsorUsed = sponsored ? 3n * 3_700n : 0n;
  const bound = used + drafted.state + (sponsored ? SPONSOR_MODE_1 : 0n);
  return { used: used + sponsorUsed, maxWork: bound + DRAFT_WORK_MARGIN };
}

/** The draft the node would answer for `request`. */
export function nodeDraft(request: Record<string, unknown>, now: number) {
  const { codec } = mustDraft(request);
  const work = draftWork(request);
  // The bytes don't depend on the figures: every header field is fixed in
  // width, so a first pass at maxFee 0 gives the size.
  const size = signedSize(
    unsignedOf(request, nodeHeader(request, work.maxWork, 0n, now))
  );
  const worst = atFloors(size, work.maxWork);
  const header = nodeHeader(request, work.maxWork, (worst * 9n) / 4n, now);
  const { tx, body } = unsignedOf(request, header);
  const sponsored = header.feeMode === 1;
  const { tipPerRU, ...envelopeHeader } = header;
  return {
    txId: txIdOf(tx),
    opType: codec.opType,
    opName: request["opType"],
    opVersion: codec.opVersion,
    typedData: {
      domain: { name: "6529 Network", version: "1", salt: TX_NETWORK },
      primaryType: codec.primaryType,
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "salt", type: "bytes32" },
        ],
        ...pinnedTypes(codec.primaryType),
      },
      message: { header, body },
    },
    unsigned: toHex(encodeUnsignedTx(tx)),
    // The envelope's header is the record's JSON (header_json): tipPerRu.
    envelope: {
      networkId: TX_NETWORK,
      header: { ...envelopeHeader, tipPerRu: tipPerRU },
    },
    signatures: [
      { role: 0, keyType: 1, signer: String(request["signer"]).toLowerCase() },
    ],
    fee: {
      maxWork: header.maxWork,
      worst: worst.toString(),
      maxFee: header.maxFee,
      sizeBytes: size,
    },
    feePayer: sponsored
      ? {
          kind: "sponsor",
          mode: 1,
          account: SPONSOR,
          allowanceId: ALLOWANCE,
          paysFailure: true,
          failurePayer: null,
        }
      : { kind: "wallet", account: String(request["signer"]).toLowerCase() },
    sponsorApproval: null,
    handleClaimTdh: null,
    readAt: HEAD,
    // whether the signer's wallet has rules on the chain; the route sets it
    walletPolicy: false,
  };
}

/** What a block charges for `draft` (module doc), for its record. */
function chargeOf(
  request: Record<string, unknown>,
  draft: ReturnType<typeof nodeDraft>
) {
  const { used } = draftWork(request);
  return {
    ruUsed: Number(used),
    feePaid: atFloors(draft.fee.sizeBytes, used).toString(),
  };
}

/**
 * A transaction's bytes once signed with keyType 1: its unsigned bytes and
 * the one signature, which a transfer's 342 bytes (fees.rs TRANSFER_BYTES)
 * less its own unsigned bytes measure.
 */
function signedSize(built: ReturnType<typeof unsignedOf>): number {
  const sample = unsignedOf(
    {
      opType: "BALANCE_TRANSFER",
      signer: ZERO32.slice(0, 42),
      body: {
        assetId: ZERO32,
        amount: "0",
        recipientKind: 2,
        recipient: ZERO32,
        memo: ZERO32,
      },
    },
    nodeHeader({ signer: ZERO32.slice(0, 42) }, 0n, 0n, 60_000)
  );
  const signature = TRANSFER_BYTES - encodeUnsignedTx(sample.tx).length;
  return encodeUnsignedTx(built.tx).length + signature;
}

/**
 * Each field of a struct, as `each` writes it; an absent struct is read as
 * one with every field absent.
 */
function fieldsOf(
  type: StructType,
  value: unknown,
  each: (type: CeType, value: unknown) => unknown
): Record<string, unknown> {
  const record = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    type.fields.map(([name, inner]) => [name, each(inner, record[name])])
  );
}

/**
 * A body value as the node's typed data writes it (draft.rs): integers past
 * 32 bits as decimal strings, smaller ones as numbers, bytes in lower case,
 * and an optional value left out as its zero.
 */
function messageValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
    case "int":
      return type.bits > 32 ? String(value) : Number(value);
    case "address":
    case "bytes":
    case "bytesN":
      return String(value).toLowerCase();
    case "list":
    case "set":
      return (value as unknown[]).map((item) => messageValue(type.item, item));
    case "optional":
      return messageValue(type.inner, value ?? zeroValue(type.inner));
    case "struct":
      return fieldsOf(type, value, messageValue);
    case "bool":
    case "string":
      return value;
  }
}

/** A message value as the codec takes it: integers past 32 bits as bigint. */
function codecValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
    case "int":
      return type.bits > 32 ? BigInt(String(value)) : Number(value);
    case "list":
    case "set":
      return (value as unknown[]).map((item) => codecValue(type.item, item));
    case "optional":
      return codecValue(type.inner, value);
    case "struct":
      return fieldsOf(type, value, codecValue);
    default:
      return value;
  }
}

/** The unsigned transaction of `request` under `header`, and its body. */
function unsignedOf(
  request: Record<string, unknown>,
  header: ReturnType<typeof nodeHeader>
) {
  const op = mustDraft(request).codec;
  const body = fieldsOf(op.body, askBodyOf(request), messageValue);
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
    body: fieldsOf(op.body, body, codecValue),
  } as Parameters<typeof txIdOf>[0];
  return { tx, body };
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
    QUIETHARBOR.wallets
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
      // routes.rs status: data alone, no read stamp; its first fields, the
      // ones a screen here could read
      return route.fulfill({
        headers: CORS,
        json: {
          data: {
            api: 1,
            node: "0.31.10",
            ready: true,
            notReady: null,
            lagSlots: 0,
            head: stamp("head", now),
            finalized: stamp("finalized", now),
            pinnable: null,
            ruleVersion: RULE_VERSION,
          },
        },
      });
    }
    if (path === "/v1/ops") {
      return answer(route, opsAnswer(state.claimListed, state.feeAsset));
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
    const tokens = /^\/v1\/assets\/by-wallet\/(0x[0-9a-f]{40})$/.exec(path);
    if (tokens) {
      // routes.rs list: the page's rows, and where the next one starts
      const { data, next } = tokensPage(
        tokens[1] === state.me ? state.tokens : [],
        url
      );
      return route.fulfill({
        headers: CORS,
        json: { read: stamp("head", now), data, next },
      });
    }
    const nfts = /^\/v1\/holdings\/by-wallet\/(0x[0-9a-f]{40})$/.exec(path);
    if (nfts) {
      const holder = nfts[1] as Hex;
      return answer(
        route,
        holdingsPage(state, holder, holder === state.me ? state.nfts : [], url)
      );
    }
    const wallet = /^\/v1\/wallets\/(0x[0-9a-f]{40})$/.exec(path);
    if (wallet) {
      const read = walletRead(state, wallet[1] as string, now);
      return read === null ? notFound(route, "no_rules") : answer(route, read);
    }
    const sponsors = /^\/v1\/sponsors\/for\/(0x[0-9a-f]{40})$/.exec(path);
    if (sponsors) {
      // sponsors.rs route_for: allowance_json, then covers and the slots
      const mine = state.sponsored && sponsors[1] === state.me;
      return answer(route, {
        address: sponsors[1],
        identity: mine ? NORTHLIGHT.principalId.toLowerCase() : null,
        allowances: mine
          ? [
              {
                allowanceId: ALLOWANCE,
                sponsor: SPONSOR,
                beneficiaries: [{ kind: "address", value: state.me }],
                ops: [{ code: "0x0901", name: "BALANCE_TRANSFER" }],
                perActionCap: units("1"),
                perBeneficiaryCap: units("5"),
                totalCap: units("5"),
                perBeneficiaryDayCap: units("1"),
                perBeneficiaryDayFailCap: units("1"),
                flags: 1,
                expiresAt: String(now + 20 * DAY),
                left: units("5"),
                uses: [],
                covers: ["0x0901"],
                addressSlot: 0,
                identitySlot: null,
              },
            ]
          : [],
        complete: true,
        asOf: HEAD,
      });
    }
    const balance = /^\/v1\/state\/0x090102([0-9a-f]{64})([0-9a-f]{64})$/.exec(
      path
    );
    if (balance) {
      // json.rs record_json: the family, key, value and their fields; the
      // value's bytes are the family, schema version 1 and the amount
      // (chain-state records.rs encode_value)
      const holder = `0x${(balance[1] as string).slice(24)}`;
      const amount =
        `0x${balance[2]}` === CURRENCY ? BALANCES(state)[holder] : undefined;
      return answer(route, {
        family: "0x0901",
        key: path.slice(10),
        value: amount
          ? `0x09010001${BigInt(amount).toString(16).padStart(32, "0")}`
          : null,
        name: "Balance",
        keyFields: {
          holderKind: 2,
          holder: `0x${balance[1]}`,
          assetId: `0x${balance[2]}`,
        },
        valueFields: amount ? { amount } : null,
      });
    }
    if (path === "/v1/draft" && request.method() === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.drafts.push(body);
      if (state.hold !== null) {
        await state.hold;
      }
      if (draftedOf(body) === null) {
        return route.fulfill({
          status: 400,
          headers: CORS,
          json: {
            read: stamp("head", now),
            error: { code: "bad_request", message: "not drafted here" },
          },
        });
      }
      const draft = {
        ...nodeDraft(body, Date.now()),
        walletPolicy:
          body["signer"] === NORTHLIGHT.second && state.second !== "none",
      };
      state.answered.push({
        txId: draft.txId,
        unsigned: draft.unsigned,
        opType: draft.opType,
        ...chargeOf(body, draft),
      });
      return answer(route, draft);
    }
    if (path === "/v1/submit" && request.method() === "POST") {
      const body = request.postDataJSON() as {
        unsigned: Hex;
        signatures: unknown[];
      };
      state.submits.push(body);
      const drafted = state.answered.find((a) => a.unsigned === body.unsigned);
      // draft.rs submit_within: the pool took it
      return answer(route, {
        txId: drafted?.txId ?? ZERO32,
        accepted: true,
        eligibleAt: now,
        opType: drafted?.opType ?? 0,
      });
    }
    const tx = /^\/v1\/tx\/(0x[0-9a-f]{64})$/.exec(path);
    if (tx) {
      // draft.rs tx_status: in the pool, only the id and "pending"; in a
      // block, the block, its place and the result. Read at the default
      // side, the finalized one.
      const op = state.ops.get(tx[1] as string);
      if (op !== undefined) {
        const final = op.final ?? op.status !== "in_block";
        const height = final ? 1204 : FINALIZED;
        return answer(
          route,
          {
            txId: tx[1],
            status: op.status,
            final,
            height: 1204,
            block: `0x${(1204).toString(16).padStart(64, "b")}`,
            position: 1,
            opType: op.opType,
            result: {
              ...op.result,
              detail: 0,
              feePaid: op.feePaid,
              ruUsed: 41_000,
            },
            row: op.row,
          },
          { ...stamp("finalized", now), height, finalizedHeight: height }
        );
      }
      const done = state.answered.find((a) => a.txId === tx[1]);
      const final = state.txStatus === "final" ? 1204 : FINALIZED;
      const read = {
        ...stamp("finalized", now),
        height: final,
        finalizedHeight: final,
      };
      if (state.txStatus === "pending") {
        return answer(route, { txId: tx[1], status: "pending" }, read);
      }
      return answer(
        route,
        {
          txId: tx[1],
          status: state.txStatus,
          final: state.txStatus === "final",
          height: 1204,
          block: `0x${(1204).toString(16).padStart(64, "b")}`,
          position: 0,
          opType: done?.opType,
          result: {
            code: "0x0000",
            name: "OK",
            detail: 0,
            feePaid: done?.feePaid ?? "0",
            ruUsed: done?.ruUsed ?? 0,
          },
        },
        read
      );
    }
    return notFound(route);
  });
}
