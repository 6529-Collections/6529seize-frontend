import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { Page, Route } from "@playwright/test";
import { type Hex, hexToBytes, sha256 } from "viem";
import { ASSET_6529_ID } from "@/lib/chain/codec/rules";
import {
  keyAuthAtKey,
  keyAuthKey,
  validatorAuthKey,
} from "@/lib/identity-page/validatorKeys";
import fixture from "./identityPageFixture.json";

/**
 * The identity page sandbox's 6529 chain gateway, answered in the browser,
 * and to the page's server where a test serves it:
 * "northlight" with three wallets, two validators, $fake6529 waiting and a
 * shared wallet's payment; "quietharbor" with two wallets and two
 * validators. Every handle, wallet, key and id is made up.
 */

const CORS = { "access-control-allow-origin": "*" };
/**
 * The gateway's address: the fixture's, or the run's own, so runs side by
 * side don't answer each other's server reads.
 */
const GATEWAY =
  process.env["PLAYWRIGHT_IDENTITY_PAGE_GATEWAY_URL"]?.trim() ||
  fixture.gateway;
const north = fixture.northlight;
const quiet = fixture.quietharbor;
const ONE = 10n ** 18n;
/**
 * Days are UTC days from 1 Jan 1970. Fri 20 Nov 2026: the first day the
 * chain named one of northlight's keys, so its validator_since.
 */
const FIRST_DAY = 20_777;
/** Tue 1 Dec 2026. */
const SECOND_DAY = 20_788;
/**
 * Wed 18 Nov 2026: the day quietharbor came onto the chain and named its
 * keys, so its validator_since.
 */
const QUIET_DAY = 20_775;
/** Thu 10 Dec 2026, the last counted TDH day. */
const TDH_DAY = 20_797;

const units = (whole: string) => {
  const [int = "0", fraction = ""] = whole.split(".");
  return (
    BigInt(int) * ONE +
    BigInt(fraction.padEnd(18, "0").slice(0, 18))
  ).toString();
};

const chainIdentity = (
  principalId: string,
  handle: string,
  wallets: readonly string[],
  extra: Record<string, unknown>
) => ({
  principalId,
  kind: "identity",
  status: "active",
  handle,
  anchor: wallets[0],
  primary: wallets[0],
  wallets,
  profile: null,
  mergedInto: null,
  merge: null,
  hasPolicy: false,
  validatorSeat: null,
  seatDefault: null,
  ...extra,
});

/**
 * northlight's details document, as the import writes one: version 1, at
 * the identity's creation height, unsigned (its signature is the 4-byte
 * zero length). Its fields are the ones this sandbox gives northlight
 * elsewhere: the About and website 6529.io shows, its classification, and
 * the banner colors the validator app shows. It has no name or picture.
 *
 * Its bytes are written out, so this file loads without the app's
 * environment, as Playwright's runner does; a Jest test writes the same
 * document with the page's own writer and compares.
 */
const NORTH_DETAILS_BYTES = `0x${[
  "00000012363532392e50726f66696c65446f632e76316e0f3a9c3a9c3a9c3a9c",
  "3a9c3a9c3a9c3a9c3a9c3a9c3a9c3a9c3a9c3a9c3a9c00000001000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "00050000000762616e6e65723100000007233166336138610000000762616e6e",
  "65723200000007233066373636650000000362696f00000039436f6c6c656374",
  "696e672073696e636520323032312e204d6f73746c79204d656d65732c20736f",
  "6d652067656e65726174697665206172742e0000000e636c6173736966696361",
  "74696f6e0000000950534555444f4e594d00000007776562736974650000001a",
  "68747470733a2f2f6e6f7274686c696768742e6578616d706c6500000000",
].join("")}` as Hex;

export const NORTH_DETAILS = (() => {
  const bytes = hexToBytes(NORTH_DETAILS_BYTES);
  const cid = `0x01551220${sha256(bytes).slice(2)}` as Hex;
  return {
    bytes,
    cid,
    profile: { docCid: cid, version: 1, updatedHeight: north.createdHeight },
  };
})();

const NORTHLIGHT = chainIdentity(
  north.principalId,
  north.handle,
  [north.primary, north.validatorWallet, north.madeWallet],
  {
    createdHeight: north.createdHeight,
    createdMs: north.createdMs,
    profile: NORTH_DETAILS.profile,
    hasPolicy: true,
    validatorSeat: { account: north.validatorWallet, setHeight: 1810 },
    seatDefault: { account: north.validatorWallet },
    level: { level: 134, tdh: "91204330", tdhDay: TDH_DAY },
    rep: { total: "4952507", raters: 497 },
    nic: { total: "2818500", raters: 141 },
  }
);

const QUIETHARBOR = chainIdentity(
  quiet.principalId,
  quiet.handle,
  quiet.wallets,
  {
    createdHeight: quiet.createdHeight,
    createdMs: quiet.createdMs,
    validatorSeat: { account: quiet.wallets[0], setHeight: 13040 },
    seatDefault: { account: quiet.wallets[0] },
    level: { level: 61, tdh: "1211820", tdhDay: TDH_DAY },
    rep: { total: "318400", raters: 64 },
    nic: { total: "142000", raters: 23 },
  }
);

/**
 * northlight with five more made-up wallets on the chain, eight in all: the
 * most the ring's row draws.
 */
const NORTHLIGHT_EIGHT_WALLETS = {
  ...NORTHLIGHT,
  wallets: [
    ...NORTHLIGHT.wallets,
    ...[1, 2, 3, 4, 5].map((i) => `0x${String(i).padStart(40, "0")}`),
  ],
};

/**
 * northlight's profile document, version 2, which the holder signed after the
 * import: its own About, banner colours and website, and its 6529.io picture
 * as a URL, which 6529.io doesn't fetch. Its bytes end in an empty signature
 * (4 zero bytes).
 */
export const IDENTITY_PAGE_DOCUMENT = {
  about:
    "Northern skies, the Memes since season 2, and a few generative pieces.",
  banner1: "#312e81",
  banner2: "#be185d",
  classification: "PSEUDONYM",
  website: "https://northlight.example/skies",
} as const;
/**
 * northlight's version-1 document as the import wrote it, at height 2000,
 * before the import finished at 2100: a copy of 6529.io that 6529.io has
 * since moved on from. 6529.io's own values win over it.
 */
export const IDENTITY_PAGE_IMPORTED_DOCUMENT = {
  about: "An older About, from before the move.",
  banner1: "#4c1d95",
  banner2: "#9d174d",
  website: "https://older.example",
} as const;
const IMPORT_DONE_HEIGHT = 2100;

// ProfileDoc.v1 bytes, written here so the page's own reader checks them:
// each string after its u32 length, the fields in key order.
const u32 = (n: number) => n.toString(16).padStart(8, "0");
const text = (value: string) => {
  const hex = Buffer.from(value, "utf8").toString("hex");
  return u32(hex.length / 2) + hex;
};
const cidOf = (bytes: Buffer) =>
  `0x01551220${createHash("sha256").update(bytes).digest("hex")}`;
function documentBytes(
  version: number,
  prev: string | null,
  values: {
    readonly about: string;
    readonly banner1: string;
    readonly banner2: string;
    readonly classification?: string;
    readonly discord?: string;
    readonly website: string;
  }
): Buffer {
  const fields: readonly (readonly [string, string])[] = [
    ["avatar", "https://pictures.example/northlight.webp"],
    ["banner1", values.banner1],
    ["banner2", values.banner2],
    ["bio", values.about],
    ...(values.classification
      ? [["classification", values.classification] as const]
      : []),
    ["displayName", north.handle],
    ...(values.discord
      ? [["statement.SOCIAL_MEDIA_ACCOUNT.DISCORD.0", values.discord] as const]
      : []),
    ["website", values.website],
  ];
  return Buffer.from(
    text("6529.ProfileDoc.v1") +
      north.principalId.slice(2) +
      u32(version) +
      (prev === null ? u32(0) : u32(36) + prev.slice(2)) +
      "5d".repeat(32) + // nonce
      u32(fields.length) +
      fields.map(([key, value]) => text(key) + text(value)).join("") +
      u32(0), // sig: none
    "hex"
  );
}
const IMPORTED_BYTES = documentBytes(1, null, IDENTITY_PAGE_IMPORTED_DOCUMENT);
/** CIDv1, raw, sha2-256, in hex, as the chain names it. */
const IMPORTED_CID = cidOf(IMPORTED_BYTES);
const DOCUMENT_BYTES = documentBytes(2, IMPORTED_CID, IDENTITY_PAGE_DOCUMENT);
const DOCUMENT_CID = cidOf(DOCUMENT_BYTES);
const STATEMENT_BYTES = documentBytes(2, IMPORTED_CID, {
  ...IDENTITY_PAGE_DOCUMENT,
  discord: north.handle,
});
const STATEMENT_CID = cidOf(STATEMENT_BYTES);
/** The bytes the gateway's document store serves, by CID. */
const DOCUMENTS = new Map([
  [DOCUMENT_CID, DOCUMENT_BYTES],
  [STATEMENT_CID, STATEMENT_BYTES],
  [IMPORTED_CID, IMPORTED_BYTES],
]);

/** northlight with that profile document named on the chain. */
const NORTHLIGHT_WITH_DOCUMENT = {
  ...NORTHLIGHT,
  profile: { docCid: DOCUMENT_CID, version: 2, updatedHeight: 2300 },
};
/** northlight still on the import's own document. */
const NORTHLIGHT_WITH_IMPORTED = {
  ...NORTHLIGHT,
  profile: { docCid: IMPORTED_CID, version: 1, updatedHeight: 2000 },
};

/** northlight with only its primary wallet on the chain. */
const NORTHLIGHT_ONE_WALLET = {
  ...NORTHLIGHT,
  wallets: NORTHLIGHT.wallets.slice(0, 1),
};

const IDENTITY_BY_WALLET = new Map<string, unknown>([
  ...NORTHLIGHT.wallets.map((wallet) => [wallet, NORTHLIGHT] as const),
  ...QUIETHARBOR.wallets.map((wallet) => [wallet, QUIETHARBOR] as const),
]);

const BLOCK_TIMES = new Map<number, number>([
  [north.createdHeight, north.createdMs],
  [quiet.createdHeight, quiet.createdMs],
]);

const pubkey = (code: string) => `0x${"8b".repeat(44)}${code}`;
const keyId = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

interface FixtureKey {
  readonly id: string;
  readonly code: string;
  readonly day: number;
  readonly share: number;
}

const VALIDATOR_KEYS: readonly FixtureKey[] = [
  { id: keyId(0x9f3a), code: "9f3a2c71", day: FIRST_DAY, share: 5000 },
  { id: keyId(0xc7d2), code: "c7d2e9a4", day: SECOND_DAY, share: 5000 },
];

const QUIET_KEYS: readonly FixtureKey[] = [
  { id: keyId(0x51c0), code: "51c0e7a2", day: QUIET_DAY, share: 6000 },
  { id: keyId(0xa4e9), code: "a4e9b310", day: QUIET_DAY, share: 4000 },
];

/** One wallet's validator authorization and its keys, as chain state. */
function validatorState(
  wallet: string,
  keys: readonly FixtureKey[],
  weight: string,
  candidateAt: string
): (readonly [string, Record<string, unknown>])[] {
  const authDay = Math.min(...keys.map((key) => key.day));
  return [
    [
      validatorAuthKey(wallet),
      {
        authVersion: 1,
        authDay,
        wallet,
        machineGroup: 0,
        keys: keys.length,
        listed: keys.length,
        candidateAt,
        weight,
        weightDay: TDH_DAY,
        authorizedMs: String(authDay * 86_400_000),
        // A counted vote an hour before the fixture loads, so its
        // validators stay inside the 7-day lease on any day it runs.
        lastVoteMs: String(Date.now() - 3_600_000),
      },
    ],
    ...keys.flatMap((key, index) => [
      [keyAuthAtKey(wallet, index), { keyId: key.id }] as const,
      [
        keyAuthKey(key.id),
        {
          account: wallet,
          pubkey: pubkey(key.code),
          share: key.share,
          status: 1,
          changedDay: key.day,
          index,
        },
      ] as const,
    ]),
  ];
}

/** The chain state the Validators tab reads, by key. */
const STATE = new Map<string, Record<string, unknown>>([
  // Their places on the chain's list of validator candidates.
  ...validatorState(north.validatorWallet, VALIDATOR_KEYS, "3200", "17"),
  ...validatorState(quiet.wallets[0]!, QUIET_KEYS, "840", "42"),
]);

const BALANCES: Record<string, string> = {
  [north.primary]: "12480.5",
  [north.validatorWallet]: "3200",
  [north.madeWallet]: "0",
  [quiet.wallets[0]!]: "840.25",
  [quiet.wallets[1]!]: "120",
};

const currency = (wallet: string) => ({
  assetId: ASSET_6529_ID,
  amount: units(BALANCES[wallet] ?? "0"),
  kind: 1,
  kindName: "currency",
  symbol: "$fake6529",
  decimals: 18,
});

const ASSETS: Record<string, unknown[]> = {
  [north.primary]: [
    currency(north.primary),
    {
      assetId: `0x${"00".repeat(31)}21`,
      amount: "120",
      kind: 2,
      kindName: "token",
      symbol: "GOLD",
      decimals: 0,
    },
    {
      assetId: `0x${"00".repeat(31)}22`,
      amount: "45",
      kind: 2,
      kindName: "token",
      symbol: "POOL",
      decimals: 1,
    },
  ],
};

/** One holding as /v1/holdings/by-wallet gives it: counts as strings. */
const holding = (work: string, quantity: string) => ({
  workId: `0x${work.repeat(32)}`,
  classIndex: 1,
  numbered: false,
  quantity,
  locked: "0",
  granted: "0",
  primaryQty: "0",
  openReceipts: 0,
  avgAcquiredMs: 1796000000000,
});

const HOLDINGS: Record<string, unknown[]> = {
  [north.primary]: [holding("a1", "5"), holding("a2", "3")],
};

const HELD: Record<string, unknown[]> = {
  [north.validatorWallet]: [
    {
      pendingId: `0x${"e1".repeat(32)}`,
      amount: units("25"),
      expiresAt: "1797000000000",
      sentAt: "1796400000000",
      txId: `0x${"e2".repeat(32)}`,
      // A made-up wallet that sent it.
      sender: `0x${"5e".repeat(20)}`,
    },
  ],
};

/**
 * The shared wallet's payment waiting for northlight's approval: 250.00
 * $fake6529 to a wallet with no identity, made Wed 9 Dec 13:00 UTC, open
 * until Wed 16 Dec 13:00 UTC.
 */
const PAYEE = "0x51a7e3c09b2d4f6a8e1c3b5d7f9a2c4e6b8d0f13";
const PROPOSAL = {
  proposalId: `0x${"5a".repeat(32)}`,
  createdMs: "1796821200000",
  expiresMs: "1797426000000",
  /** The shared wallet's other member, made up. */
  otherMember: `0x${"2b6d".repeat(10)}`,
  /** As the list row carries a payment: the recipient word is padded. */
  action: {
    assetId: ASSET_6529_ID,
    amount: units("250"),
    recipientKind: 2,
    recipient: `0x${"00".repeat(12)}${PAYEE.slice(2)}`,
    to: { kind: "address", address: PAYEE },
    memo: `0x${"00".repeat(32)}`,
    opType: "0x0901",
  },
};

const rule = (cls: number) => ({ class: cls, op: 1, inputs: [], arg: "0x00" });
const MEMBER_KINDS: Record<number, string> = {
  1: "wallet",
  2: "account",
  3: "helper",
  4: "helperAccount",
};
const member = (kind: number, address: string) => ({
  kind,
  kindName: MEMBER_KINDS[kind] ?? "unknown",
  id: `0x${address.slice(2).padStart(64, "0")}`,
  address,
});

/**
 * Each wallet's own rules, as the validator page's made-up identity has
 * them: the primary sends up to 100 a day, with a recovery code and one
 * recovery contact; the wallet made on a computer up to 250, with a
 * recovery code; the validator's wallet has no rules of its own.
 */
const WALLET_RULES: Record<string, unknown> = {
  [north.primary]: {
    wallet: north.primary,
    policy: {
      members: [
        member(1, north.primary),
        member(1, `0x${"c0de".repeat(10)}`),
        member(3, `0x${"4e1f".repeat(10)}`),
      ],
      nodes: [1, 2, 3, 4, 5].map(rule),
      dailyLimit: units("100"),
      recoveryDelayDays: 7,
    },
    lock: null,
    pending: null,
  },
  [north.madeWallet]: {
    wallet: north.madeWallet,
    policy: {
      members: [
        member(1, `0x${"9a55".repeat(10)}`),
        member(1, `0x${"c0d2".repeat(10)}`),
      ],
      nodes: [1, 2, 3, 4, 5].map(rule),
      dailyLimit: units("250"),
      recoveryDelayDays: 7,
    },
    lock: null,
    pending: null,
  },
};

/** Answers a gateway path; undefined: not one this fixture knows. */
export function gatewayAnswer(pathname: string): unknown {
  const path = pathname.toLowerCase();
  let match = /^\/v1\/identities\/by-wallet\/(0x[0-9a-f]{40})$/.exec(path);
  if (match) return IDENTITY_BY_WALLET.get(match[1]!) ?? null;
  match = /^\/v1\/identities\/by-handle\/([^/]+)$/.exec(path);
  if (match) {
    return match[1] === north.handle
      ? NORTHLIGHT
      : match[1] === quiet.handle
        ? QUIETHARBOR
        : null;
  }
  // The Proxy tab: neither identity has given or holds proxy TDH.
  if (/^\/v1\/ptdh\/grants\/by-(grantor|grantee)\/0x[0-9a-f]+$/.test(path)) {
    return [];
  }
  match = /^\/v1\/blocks\/(\d+)$/.exec(path);
  if (match) {
    const time = BLOCK_TIMES.get(Number(match[1]));
    return time
      ? {
          height: Number(match[1]),
          slot: 0,
          time,
          root: `0x${"b0".repeat(32)}`,
        }
      : null;
  }
  match = /^\/v1\/state\/(0x[0-9a-f]+)$/.exec(path);
  if (match) {
    const valueFields = STATE.get(match[1]!) ?? null;
    return { key: match[1], value: valueFields ? "0x01" : null, valueFields };
  }
  match = /^\/v1\/assets\/by-wallet\/(0x[0-9a-f]{40})$/.exec(path);
  if (match) {
    const wallet = match[1]!;
    return ASSETS[wallet] ?? (wallet in BALANCES ? [currency(wallet)] : []);
  }
  match = /^\/v1\/holdings\/by-wallet\/(0x[0-9a-f]{40})$/.exec(path);
  if (match) {
    const holdings = HOLDINGS[match[1]!] ?? [];
    return { count: holdings.length, more: false, next: null, holdings };
  }
  match = /^\/v1\/wallets\/(0x[0-9a-f]{40})$/.exec(path);
  if (match) return WALLET_RULES[match[1]!] ?? null;
  match = /^\/v1\/held\/(0x[0-9a-f]{40})$/.exec(path);
  if (match) {
    const waiting = HELD[match[1]!] ?? [];
    return {
      address: match[1],
      usedChain: true,
      holdsNow: true,
      waitingForYou: waiting,
      yourWaitingSends: [],
      complete: true,
      counts: { asSender: 0, asRecipient: waiting.length },
    };
  }
  match = /^\/v1\/policy\/by-member\/(0x[0-9a-f]{40})$/.exec(path);
  if (match) {
    // As the chain answers it: what it says of the wallet, and the
    // accounts whose signing rules name it (none for most wallets).
    const identity = IDENTITY_BY_WALLET.get(match[1]!) as
      | { readonly principalId: string }
      | undefined;
    return {
      wallet: match[1],
      proven: true,
      boundTo: identity?.principalId ?? null,
      accounts:
        match[1] === north.primary
          ? [
              {
                account: north.sharedWallet,
                kind: "shared",
                handle: null,
                member: true,
                inWaitingChange: false,
                classes: ["money", "policy"],
              },
            ]
          : [],
    };
  }
  if (path === `/v1/shared/${north.sharedWallet}/proposals`) {
    return [
      {
        proposalId: PROPOSAL.proposalId,
        account: north.sharedWallet,
        creator: { member: true },
        ruleVersion: 9,
        queuedMs: "0",
        status: "open",
        takesApprovals: true,
        closedWhy: null,
        memberApprovals: 1,
        approvals: 1,
        createdMs: PROPOSAL.createdMs,
        expiresMs: PROPOSAL.expiresMs,
        action: PROPOSAL.action,
      },
    ];
  }
  if (path === `/v1/proposal/${PROPOSAL.proposalId}`) {
    return {
      proposalId: PROPOSAL.proposalId,
      account: north.sharedWallet,
      status: "open",
      takesApprovals: true,
      closedWhy: null,
      memberApprovals: 1,
      approvals: 1,
      createdMs: PROPOSAL.createdMs,
      expiresMs: PROPOSAL.expiresMs,
      action: PROPOSAL.action,
      // northlight's primary hasn't approved; the other member has.
      members: [
        { address: north.primary, approved: false },
        { address: PROPOSAL.otherMember, approved: true },
      ],
    };
  }
  if (path === `/v1/policy/${north.principalId}`) {
    return {
      account: north.principalId,
      kind: "identity",
      status: "active",
      // As the chain gives a policy: its members, and each class's rule
      // as a tree with its figures. Any one of the two wallets signs.
      policy: {
        version: 1,
        members: [
          { index: 0, address: north.primary, bound: true },
          { index: 1, address: north.validatorWallet, bound: true },
        ],
        rules: (["money", "policy", "recovery"] as const).map((name) => ({
          class: name,
          tree: {
            op: "any",
            of: [
              { op: "member", member: 0 },
              { op: "member", member: 1 },
            ],
          },
          direct: true,
          fewest: 1,
          most: 1,
          alone: [0, 1],
        })),
        recovery: true,
      },
      pending: null,
      seq: "3",
      nowMs: "1797000000000",
      cameDue: false,
      wallets: [north.primary, north.validatorWallet, north.madeWallet].map(
        (address) => ({ address, proven: true })
      ),
    };
  }
  // An identity with no signing rules: the chain still answers, with no
  // policy, and lists its bound wallets.
  if (path === `/v1/policy/${quiet.principalId}`) {
    return {
      account: quiet.principalId,
      kind: "identity",
      status: "active",
      policy: null,
      pending: null,
      seq: null,
      nowMs: "1797000000000",
      wallets: quiet.wallets.map((address) => ({ address, proven: true })),
    };
  }
  if (path === `/v1/identities/${north.principalId}/keys`) {
    const key = (n: number, live: boolean) => ({
      keyId: keyId(0xd000 + n),
      // The chain gives a key's type as its number: 2, a session key.
      keyType: 2,
      publicKey: `0x${"4c".repeat(32)}`,
      status: "active",
      grant: { live, budgets: [], status: "active", expiresAt: 1797000000000 },
    });
    return {
      principalId: north.principalId,
      timeMs: 1796025600000,
      keys: [key(1, true), key(2, false)],
      more: false,
    };
  }
  const page = (name: string, rows: unknown[]) => ({
    count: rows.length,
    more: false,
    next: null,
    [name]: rows,
  });
  if (path === `/v1/works/by-identity/${north.principalId}`) {
    return page("works", [{ workId: `0x${"b1".repeat(32)}` }]);
  }
  if (path === `/v1/collections/by-identity/${north.principalId}`) {
    return page("collections", [{ collectionId: `0x${"c1".repeat(32)}` }]);
  }
  if (path === `/v1/works/by-identity/${quiet.principalId}`) {
    return page("works", []);
  }
  if (path === `/v1/collections/by-identity/${quiet.principalId}`) {
    return page("collections", []);
  }
  return undefined;
}

/** The control read of an identity; null: no identity has that id. */
function controlAnswer(path: string): unknown {
  const match = /^\/v1\/identities\/(0x[0-9a-f]{64})\/control$/.exec(path);
  if (!match) return undefined;
  const identity =
    match[1] === north.principalId
      ? NORTHLIGHT
      : match[1] === quiet.principalId
        ? QUIETHARBOR
        : null;
  if (!identity) return null;
  return {
    principalId: identity.principalId,
    controlRule: true,
    decides: identity !== NORTHLIGHT,
    policyInForce: identity === NORTHLIGHT,
    tdhDay: TDH_DAY,
    wallets: identity.wallets.map((wallet, index) => ({
      wallet,
      standing: index < 2 ? "senior" : "junior",
    })),
    seniors: Math.min(identity.wallets.length, 2),
    atOnceSigners: 2,
    memberChangeDelayMs: 7 * 86_400_000,
    pending: [],
    lapsed: [],
  };
}

/** The read stamp the chain puts on every answer: made up. */
const READ = {
  at: "head",
  height: 2410,
  headHeight: 2410,
  finalizedHeight: 2408,
  network: `0x${"6e".repeat(32)}`,
  root: `0x${"b0".repeat(32)}`,
  slot: 2410,
  time: 1797000000000,
};

/** The chain's code for a read that finds nothing at `path`. */
const notFoundCode = (path: string): string =>
  /^\/v1\/wallets\/0x[0-9a-f]{40}$/.test(path) ? "no_rules" : "not_found";

/** The routes that answer a page of rows, with `next` beside the data. */
const LIST_ROUTES =
  /^\/v1\/(assets\/by-wallet|ptdh\/grants\/by-(grantor|grantee))\//;

/**
 * Answers every gateway request in the browser; records any path this
 * fixture doesn't know, and answers it as "not found".
 */
/**
 * How the gateway answers in a render: as the fixture, not at all (every
 * read fails), with no chain identity for anyone yet, with no validator
 * anywhere, with nothing waiting for anyone, with northlight under no
 * signing rules, with northlight's rules needing both its members, with
 * northlight's control read failing while the rest answers, or with
 * northlight holding eight wallets, or one, on the chain, or with northlight's
 * profile document named on the chain: one the holder signed, or the
 * import's own.
 */
export type GatewayState =
  | "fixture"
  | "down"
  | "not-on-chain"
  | "no-validators"
  | "nothing-waits"
  | "no-rules"
  | "rules-need-two"
  | "control-down"
  | "eight-wallets"
  | "sixteen-wallets"
  | "different-rep"
  | "one-wallet"
  | "profile-document"
  | "profile-with-statements"
  | "imported-document";

function stateAnswer(state: GatewayState, path: string): unknown {
  // northlight with no signing rules: the wallets' standing decides.
  if (state === "no-rules") {
    if (path === `/v1/identities/${north.principalId}/control`) {
      return {
        ...(controlAnswer(path) as object),
        decides: true,
        policyInForce: false,
      };
    }
    const control = controlAnswer(path);
    if (control !== undefined) return control;
    if (path === `/v1/policy/${north.principalId}`) {
      return {
        ...(gatewayAnswer(path) as object),
        policy: null,
        pending: null,
        seq: null,
      };
    }
  }
  // northlight's rules need both of its members, so no wallet approves a
  // change alone.
  if (
    state === "rules-need-two" &&
    path === `/v1/policy/${north.principalId}`
  ) {
    const answer = gatewayAnswer(path) as {
      readonly policy: { readonly rules: readonly object[] };
    };
    return {
      ...answer,
      policy: {
        ...answer.policy,
        rules: answer.policy.rules.map((rule) => ({
          ...rule,
          tree: {
            op: "all",
            of: [
              { op: "member", member: 0 },
              { op: "member", member: 1 },
            ],
          },
          fewest: 2,
          most: 2,
          alone: [],
        })),
      },
    };
  }
  if (state === "not-on-chain" && path.startsWith("/v1/identities/by-")) {
    return null;
  }
  // One extra REP changes progress without crossing a level threshold.
  if (state === "different-rep" && path.startsWith("/v1/identities/by-")) {
    const identity = gatewayAnswer(path);
    return identity === NORTHLIGHT
      ? { ...NORTHLIGHT, rep: { total: "4952508", raters: 497 } }
      : identity;
  }
  if (state === "sixteen-wallets" && path.startsWith("/v1/identities/by-")) {
    const identity = gatewayAnswer(path);
    return identity === NORTHLIGHT
      ? {
          ...NORTHLIGHT,
          wallets: [
            ...NORTHLIGHT_EIGHT_WALLETS.wallets,
            ...Array.from(
              { length: 8 },
              (_, i) => `0x${String(i + 6).padStart(40, "0")}`
            ),
          ],
        }
      : identity;
  }
  if (state === "eight-wallets" && path.startsWith("/v1/identities/by-")) {
    const identity = gatewayAnswer(path);
    return identity === NORTHLIGHT ? NORTHLIGHT_EIGHT_WALLETS : identity;
  }
  if (state === "one-wallet" && path.startsWith("/v1/identities/by-")) {
    const identity = gatewayAnswer(path);
    return identity === NORTHLIGHT ? NORTHLIGHT_ONE_WALLET : identity;
  }
  if (
    (state === "profile-document" || state === "profile-with-statements") &&
    path.startsWith("/v1/identities/by-")
  ) {
    const identity = gatewayAnswer(path);
    if (identity !== NORTHLIGHT) return identity;
    if (state === "profile-document") return NORTHLIGHT_WITH_DOCUMENT;
    return {
      ...NORTHLIGHT,
      profile: { ...NORTHLIGHT_WITH_DOCUMENT.profile, docCid: STATEMENT_CID },
    };
  }
  if (state === "imported-document") {
    if (path.startsWith("/v1/identities/by-")) {
      const identity = gatewayAnswer(path);
      return identity === NORTHLIGHT ? NORTHLIGHT_WITH_IMPORTED : identity;
    }
    if (path === "/v1/membership") {
      return { import: { completed: true, doneHeight: IMPORT_DONE_HEIGHT } };
    }
  }
  if (state === "no-validators" && path.startsWith("/v1/state/0x0c12")) {
    return {
      key: path.slice("/v1/state/".length),
      value: null,
      valueFields: null,
    };
  }
  if (state === "nothing-waits") {
    if (/^\/v1\/shared\/0x[0-9a-f]+\/proposals$/.test(path)) return [];
    if (/^\/v1\/held\/0x[0-9a-f]{40}$/.test(path)) {
      return { ...(gatewayAnswer(path) as object), waitingForYou: [] };
    }
  }
  return gatewayAnswer(path);
}

function validatorAnswer(url: URL, state: GatewayState) {
  const { pathname } = url;
  const day = Math.floor(READ.time / 86400000);
  const northKeys = state === "no-validators" ? [] : VALIDATOR_KEYS;
  const quietKeys = state === "no-validators" ? [] : QUIET_KEYS;
  const identities = [
    {
      principalId: north.principalId,
      wallet: north.validatorWallet,
      keys: northKeys,
    },
    {
      principalId: quiet.principalId,
      wallet: quiet.wallets[0]!,
      keys: quietKeys,
    },
  ];
  if (pathname === `/v1/validators/days/${day}`) {
    const after = url.searchParams.get("after") ?? "";
    const rows = identities
      .flatMap(({ keys, principalId }) =>
        keys
          .slice(0, 1)
          .map((k) => ({ keyId: k.id, code: k.code, principalId }))
      )
      .sort((a, b) => a.keyId.localeCompare(b.keyId));
    return {
      day,
      keys: rows.length,
      rosterRoot: keyId(900),
      kept: false,
      rows: rows.filter((r) => r.keyId > after).slice(0, 1),
    };
  }
  for (const { principalId, wallet, keys } of identities) {
    const path = `/v1/identities/${principalId}/validators`;
    const named = keys.map((k) => ({
      keyId: k.id,
      code: k.code,
      status: "named",
      share: k.share,
      namedDay: k.day,
    }));
    if (pathname === path)
      return {
        principalId,
        count: keys.length,
        standsFor: { wallet, account: `0x${"0".repeat(24)}${wallet.slice(2)}` },
        identityAccount: null,
        wallets: [
          {
            wallet,
            runs: keys.length > 0,
            keys: named.map((k, i) => ({
              ...k,
              awards: i
                ? null
                : {
                    lastAmount: units("122050.999"),
                    vesting: units("8508709.25"),
                    lastDay: day - 1,
                    settledDay: day - 2,
                  },
            })),
          },
        ],
      };
    if (pathname === path + "/days")
      return {
        principalId,
        from: day - 41,
        to: day - 1,
        held: { from: day - 5, to: day - 1 },
        gaps: [day - 3],
        keys: named.map((k, i) => ({
          ...k,
          wallet,
          listed: i ? 0 : 3,
          signed: i ? [] : [day - 5, day - 1],
          missed: i ? [] : [day - 2],
        })),
      };
  }
  return undefined;
}

interface GatewayReply {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Buffer | string;
}

const jsonReply = (status: number, data: unknown): GatewayReply => ({
  status,
  headers: { ...CORS, "content-type": "application/json" },
  body: JSON.stringify(data),
});

/** The gateway's answer, in a state, to one request. */
function gatewayReply(
  state: GatewayState,
  method: string,
  url: URL,
  unknownPaths: string[]
): GatewayReply {
  if (method === "OPTIONS") {
    return {
      status: 204,
      headers: {
        ...CORS,
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
      },
      body: "",
    };
  }
  const path = url.pathname.toLowerCase();
  if (
    state === "down" ||
    (state === "control-down" &&
      path === `/v1/identities/${north.principalId}/control`)
  ) {
    return jsonReply(503, { error: "unavailable" });
  }
  if (path === "/v1/status")
    return jsonReply(200, {
      data: {
        ready: true,
        head: { ...READ, network: fixture.networkId },
        finalized: { height: READ.finalizedHeight, network: fixture.networkId },
      },
    });
  // A document's bytes, as the gateway serves them: raw, not in JSON.
  const document = path.startsWith("/v1/docs/")
    ? DOCUMENTS.get(path.slice("/v1/docs/".length))
    : undefined;
  if (
    document !== undefined &&
    (state === "profile-document" ||
      state === "profile-with-statements" ||
      state === "imported-document")
  ) {
    return {
      status: 200,
      headers: { ...CORS, "content-type": "application/octet-stream" },
      body: document,
    };
  }
  const validator = validatorAnswer(url, state);
  if (validator !== undefined) {
    return jsonReply(200, {
      read: {
        ...READ,
        network: fixture.networkId,
        at: url.searchParams.get("at") === "head" ? "head" : "finalized",
        height:
          url.searchParams.get("at") === "head"
            ? READ.height
            : READ.finalizedHeight,
      },
      data: validator,
    });
  }
  // A state that changes a control read answers it first.
  const control = state === "no-rules" ? undefined : controlAnswer(path);
  const data = control === undefined ? stateAnswer(state, path) : control;
  if (data === undefined) {
    unknownPaths.push(`${method} ${url.pathname}`);
  }
  // As the chain answers: a read that finds nothing is a 404 with the
  // route's code; one that finds something is its data with the read
  // stamp, and a page of rows says where the next one starts.
  if (data === undefined || data === null) {
    return jsonReply(404, {
      read: READ,
      error: { code: notFoundCode(path), message: "nothing at this path" },
    });
  }
  if (path.startsWith("/v1/state/0x0c")) {
    return jsonReply(200, {
      read: { ...READ, network: fixture.networkId },
      data,
    });
  }
  return jsonReply(
    200,
    LIST_ROUTES.test(path)
      ? { read: READ, data, next: null }
      : { read: READ, data }
  );
}

/** Answers the browser's gateway reads in the page. */
export async function routeIdentityPageGateway(
  page: Page,
  unknownPaths: string[],
  state: GatewayState = "fixture"
): Promise<void> {
  await page.route(`${GATEWAY}/**`, async (route: Route) => {
    const request = route.request();
    const reply = gatewayReply(
      state,
      request.method(),
      new URL(request.url()),
      unknownPaths
    );
    await route.fulfill(reply);
  });
  // The document store: northlight's details document, by its CID. A
  // route added later answers first, so this one takes that path alone.
  await page.route(
    `${GATEWAY}/v1/docs/${NORTH_DETAILS.cid}`,
    async (route: Route) => {
      await route.fulfill({
        headers: { ...CORS, "content-type": "application/octet-stream" },
        body: Buffer.from(NORTH_DETAILS.bytes),
      });
    }
  );
}

/**
 * Answers the gateway reads the page's own server makes, at the gateway's
 * address, in a state, until the returned close is called. The browser's
 * reads never reach it: the page answers those.
 */
export async function serveIdentityPageGateway(
  state: GatewayState,
  unknownPaths: string[]
): Promise<() => Promise<void>> {
  const port = Number(new URL(GATEWAY).port);
  const listen = (host: string) =>
    new Promise<Server | null>((resolve, reject) => {
      const server = createServer((request, response) => {
        const reply = gatewayReply(
          state,
          request.method ?? "GET",
          new URL(request.url ?? "/", GATEWAY),
          unknownPaths
        );
        response.writeHead(reply.status, reply.headers);
        response.end(reply.body);
      });
      server.once("error", (error: NodeJS.ErrnoException) =>
        // A machine without IPv6 answers on 127.0.0.1 alone.
        host === "::1" && error.code === "EADDRNOTAVAIL"
          ? resolve(null)
          : reject(error)
      );
      server.listen(port, host, () => resolve(server));
    });
  const servers = (
    await Promise.all([listen("127.0.0.1"), listen("::1")])
  ).filter((server): server is Server => server !== null);
  return async () => {
    await Promise.all(
      servers.map(
        (server) =>
          new Promise<void>((resolve) => {
            server.closeAllConnections();
            server.close(() => resolve());
          })
      )
    );
  };
}

export const IDENTITY_PAGE_FIXTURE = { ...fixture, gateway: GATEWAY };
