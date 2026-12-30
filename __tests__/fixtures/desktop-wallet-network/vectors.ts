/**
 * Shared test vectors for 6529 Desktop 6529 Network signatures. Each
 * typed-data request is built the way the website signs it: the draft
 * request from the real builders (identity, waves and entry operations),
 * the gateway's zero values for empty fields, this site's pinned types and
 * `typedDataForSigning`, serialized as viem sends `eth_signTypedData_v4`.
 * The website test describes every vector; 6529 Desktop dumps the same list
 * (`buildNetworkVectors()`) and runs each request through its own parsing,
 * so both sides accept and refuse the same requests. A SETTLEMENT_REQUEST
 * has a settle header (principal zero, the decision's settle nonce series,
 * a 10-minute window); `NETWORK_SETTLE_LANE_VECTORS` pins that series.
 *
 * The post-quantum enrolment of encrypted chats (`PqEnrolment`, D258(b) F9)
 * shares the 6529 Network's domain name under the pre-genesis salt; its
 * vectors check that both sides accept exactly that schema and still refuse
 * everything else in the name.
 *
 * The wallet is a public development account (Hardhat/Anvil account 1).
 */

import {
  getTypesForEIP712Domain,
  hashTypedData,
  keccak256,
  serializeTypedData,
  stringToBytes,
  stringToHex,
  type Hex,
} from "viem";
import { publicKeyId, repCategoryId } from "@/lib/chain/codec/ids";
import type { GrantScope } from "@/lib/chain/codec/ops";
import { dripMessage } from "@/lib/chain-identity/drip";
import {
  capabilityRevoke,
  controlCancel,
  DELEGATION_SCOPE,
  delegationRevoke,
  delegationSet,
  fundIdentity,
  handleClaim,
  identityCreate,
  identityJoin,
  identityRemove,
  profileReplace,
  ratingSet,
  sessionKeyGrant,
} from "@/lib/chain-identity/identityOps";
import { typedDataForSigning } from "@/lib/chain-identity/operation";
import { profileDocumentTypedData } from "@/lib/chain-identity/profileDoc";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import type { PtdhParty } from "@/lib/chain-ptdh/gateway";
import {
  ptdhGrantRequest,
  ptdhRevokeRequest,
  type PtdhGrantInput,
} from "@/lib/chain-ptdh/ops";
import {
  decisionArchive,
  wavePauseRemove,
  wavePauseSet,
} from "@/lib/chain-waves/decisionOps";
import {
  submissionCreate,
  submissionEdit,
  submissionWithdraw,
} from "@/lib/chain-waves/entryOps";
import {
  addressWord,
  groupCreate,
  GroupMemberKind,
  GroupMetric,
  GroupPredicateMode,
  groupReplace,
  NO_BOUND,
  type ChainGroupDefinition,
} from "@/lib/chain-waves/groupOps";
import { moderationDisqualify } from "@/lib/chain-waves/moderationOps";
import {
  chainOperation,
  pollBallotSet,
  voteSet,
  waveRatingSet,
} from "@/lib/chain-waves/ops";
import {
  buildEnrolmentTypedData,
  deviceSetHash,
  PQ_DOMAIN,
  ZERO32,
} from "@/lib/e2ee/pq/records";
import { settlementRequest } from "@/lib/chain-waves/settlementOps";

/** Public development account (Hardhat/Anvil account 1), the signer. */
export const NETWORK_VECTOR_WALLET =
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
/** The production 6529 Network id (production-build-artifact.yml). */
export const NETWORK_VECTOR_ID: Hex =
  "0xf2da16732d8b1807cf341522824d9942be9c3d21def66ac1ee79610191c7dedf";
/** A clock inside every vector's header window. */
export const NETWORK_VECTOR_NOW = 1_800_000_100_000;

const OTHER_NETWORK_ID: Hex = `0x${"ab".repeat(32)}`;
const OTHER_WALLET: Hex = "0x4444444444444444444444444444444444444444";
const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
const TARGET: Hex = `0x${"22".repeat(32)}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const ENTRY: Hex = `0x${"e1".repeat(32)}`;
const POLL: Hex = `0x${"0b".repeat(32)}`;
const WAVE: Hex = `0x${"05".repeat(32)}`;
const GRANT: Hex = `0x${"9a".repeat(32)}`;
const CURRENCY: Hex =
  "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e";
const SESSION_PUBLIC_KEY: Hex = `0x${"aa".repeat(32)}`;
const SESSION_KEY_ID = publicKeyId(2, SESSION_PUBLIC_KEY);
const CID: Hex = `0x01551220${"ab".repeat(32)}`;
const MANIFEST: Hex = `0x${"5e".repeat(32)}`;
const DOC_HASH: Hex = `0x${"dc".repeat(32)}`;
const NOT_BEFORE = 1_800_000_000_000n;
const EXPIRES_AT = 1_800_003_600_000n;
const DAY_MS = 86_400_000;

/**
 * Decision ids and their settle nonce lanes:
 * `[1, 4, 5, 6, 7][keccak256(the id's 32 bytes) mod 5]`, the hash read as a
 * big-endian unsigned integer. `hexTextLane` is what hashing the `0x…` text
 * instead gives; it differs from `lane` in seven rows.
 */
export const NETWORK_SETTLE_LANE_VECTORS: readonly {
  readonly decisionId: Hex;
  readonly lane: number;
  readonly hexTextLane: number;
}[] = [
  { decisionId: `0x${"00".repeat(32)}`, lane: 5, hexTextLane: 4 },
  { decisionId: `0x${"00".repeat(31)}01`, lane: 6, hexTextLane: 1 },
  { decisionId: `0x${"ff".repeat(32)}`, lane: 1, hexTextLane: 4 },
  { decisionId: `0x${"00".repeat(31)}07`, lane: 4, hexTextLane: 7 },
  { decisionId: `0x${"00".repeat(31)}13`, lane: 7, hexTextLane: 6 },
  { decisionId: `0x${"db".repeat(32)}`, lane: 4, hexTextLane: 1 },
  { decisionId: `0x${"d7".repeat(32)}`, lane: 6, hexTextLane: 6 },
  { decisionId: `0x${"d3".repeat(32)}`, lane: 7, hexTextLane: 4 },
];

const SETTLE_LANE_SET = [1, 4, 5, 6, 7] as const;

/** The settle lane by the rule above, written apart from the page's own. */
const settleLaneOf = (decisionId: Hex): number =>
  SETTLE_LANE_SET[Number(BigInt(keccak256(decisionId)) % 5n)] ?? -1;

/** The lane a client hashing the hex text would pick (wrong). */
export const hexTextSettleLane = (decisionId: Hex): number =>
  SETTLE_LANE_SET[Number(BigInt(keccak256(stringToBytes(decisionId))) % 5n)] ??
  -1;

/** An earlier lane rule, keccak256(decisionId) mod 16 (now refused). */
const mod16SettleLane = (decisionId: Hex): number =>
  Number(BigInt(keccak256(decisionId)) % 16n);

const SETTLE_DECISION: Hex = `0x${"db".repeat(32)}`;
const SETTLE_DECISION_ONE: Hex = `0x${"d3".repeat(32)}`;
/**
 * Decisions for the two wrong-lane-rule vectors, picked so neither repeats
 * another vector's request: 0xff..ff on its mod-16 lane 9 (its own is 1),
 * and 0xd3..d3 on its hex-text lane 4 (its own is 7; lane 4 is accepted
 * only for 0xdb..db).
 */
const MOD16_DECISION: Hex = `0x${"ff".repeat(32)}`;
const HEX_TEXT_DECISION: Hex = SETTLE_DECISION_ONE;
/** A settle's 10-minute window. */
const SETTLE_EXPIRES_AT = NOT_BEFORE + 600_000n;

export type NetworkVectorExpectation =
  | {
      readonly ok: true;
      /** The page's sentence variant. */
      readonly title: string;
    }
  | {
      readonly ok: false;
      readonly problem:
        | "unknown-typed-data"
        | "unknown-message"
        | "network-rule"
        | "wrong-wallet"
        | "settle-signer"
        | "statement-mismatch"
        | "unhashable-typed-data";
    };

export interface NetworkVector {
  readonly name: string;
  readonly method: "eth_signTypedData_v4" | "personal_sign";
  /** The request's params exactly as the app sends them. */
  readonly params: readonly [string, string];
  /** What the website's browser page decides, at `NETWORK_VECTOR_NOW`. */
  readonly expect: NetworkVectorExpectation;
  /** What 6529 Desktop decides, when it differs (it has no clock, and refuses unhashable data first). */
  readonly host?: NetworkVectorExpectation;
  /** The EIP-712 digest, for typed data that both sides accept. */
  readonly digest?: Hex;
}

type Body = Readonly<Record<string, unknown>>;

type Types = Readonly<
  Record<string, readonly { readonly name: string; readonly type: string }[]>
>;

/**
 * The gateway's zero value for a field the request left empty; an absent
 * optional struct (WAVE_POLICY_REPLACE's `decision` at a wave's scope) is
 * its zero value, every field zero (chain-spec 2.8).
 */
function zeroOf(type: string, types: Types = {}): unknown {
  if (type === "string") return "";
  if (type === "bytes") return "0x";
  if (type === "bool") return false;
  if (type.endsWith("[]")) return [];
  const fixed = /^bytes(\d+)$/.exec(type);
  if (fixed) return `0x${"00".repeat(Number(fixed[1]))}`;
  if (type === "address") return `0x${"00".repeat(20)}`;
  const fields = types[type];
  if (fields !== undefined) {
    return Object.fromEntries(
      fields.map((field) => [field.name, zeroOf(field.type, types)])
    );
  }
  return "0";
}

/** The body as the gateway drafts it: every field, empty ones as zero. */
function drafted(primaryType: string, body: Body): Body {
  const types = pinnedTypes(primaryType) ?? {};
  const fields = types[`${primaryType}Body`] ?? [];
  return Object.fromEntries(
    fields.map(({ name, type }) => [
      name,
      body[name] === null || body[name] === undefined
        ? zeroOf(type, types)
        : body[name],
    ])
  );
}

interface HeaderOptions {
  readonly principal?: Hex;
  readonly keyType?: number;
  readonly keyId?: Hex;
  readonly maxFee?: bigint;
  readonly tipPerRU?: bigint;
  readonly feeMode?: number;
  readonly sponsorRef?: Hex;
  readonly notBefore?: bigint;
  readonly expiresAt?: bigint;
  readonly nonceLane?: number;
  readonly maxWork?: bigint;
}

const walletWord = (wallet: string): Hex =>
  `0x${"00".repeat(12)}${wallet.slice(2).toLowerCase()}`;

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;

function header(options: HeaderOptions) {
  return {
    ruleVersion: 7,
    principal: options.principal ?? PRINCIPAL,
    keyType: options.keyType ?? 1,
    keyId: options.keyId ?? walletWord(NETWORK_VECTOR_WALLET),
    authRef: ZERO_WORD,
    nonceLane: options.nonceLane ?? 0,
    nonce: "3",
    notBefore: (options.notBefore ?? NOT_BEFORE).toString(),
    expiresAt: (options.expiresAt ?? EXPIRES_AT).toString(),
    ethRefNumber: "0",
    ethRefHash: ZERO_WORD,
    feeMode: options.feeMode ?? 3,
    sponsorRef: options.sponsorRef ?? ZERO_WORD,
    maxFee: (options.maxFee ?? 2_250_000_000_000_000n).toString(),
    maxWork: (options.maxWork ?? 124_200n).toString(),
    tipPerRU: (options.tipPerRU ?? 0n).toString(),
  };
}

interface Built {
  readonly payload: string;
  readonly digest: Hex;
}

/** The `eth_signTypedData_v4` JSON viem sends for a draft of `operation`. */
function signed(
  operation: {
    readonly primaryType: string;
    readonly request: { readonly body: Body };
  },
  options: HeaderOptions & {
    readonly networkId?: Hex;
    /** Applied to the message as signed (after the pinned types read it). */
    readonly body?: (body: Body) => Body;
    readonly header?: (header: Body) => Body;
    readonly domain?: (domain: Body) => Body;
    readonly domainType?: readonly { name: string; type: string }[];
  } = {}
): Built {
  const { primaryType } = operation;
  const domain = {
    name: "6529 Network",
    version: "1",
    salt: options.networkId ?? NETWORK_VECTOR_ID,
  };
  const typed = typedDataForSigning({
    domain,
    primaryType,
    types: pinnedTypes(primaryType) ?? {},
    message: {
      header: header(options),
      body: drafted(primaryType, operation.request.body),
    },
  });
  // Overrides apply to the message as signed (after the pinned types read it).
  const body = typed.message["body"] as Body;
  const signedHeader = typed.message["header"] as Body;
  return serialize(
    {
      ...typed,
      domain: options.domain ? options.domain(typed.domain) : typed.domain,
      message: {
        header: options.header ? options.header(signedHeader) : signedHeader,
        body: options.body ? options.body(body) : body,
      },
    },
    options.domainType
  );
}

function serialize(
  typed: {
    readonly domain: Record<string, unknown>;
    readonly types: Record<string, readonly { name: string; type: string }[]>;
    readonly primaryType: string;
    readonly message: Record<string, unknown>;
  },
  domainType?: readonly { name: string; type: string }[]
): Built {
  const full = {
    domain: typed.domain,
    types: {
      EIP712Domain:
        domainType ?? getTypesForEIP712Domain({ domain: typed.domain }),
      ...typed.types,
    },
    primaryType: typed.primaryType,
    message: typed.message,
  } as Parameters<typeof serializeTypedData>[0];
  return {
    payload: serializeTypedData(full),
    digest: hashTypedData(full as Parameters<typeof hashTypedData>[0]),
  };
}

const wallet = NETWORK_VECTOR_WALLET as Hex;

function typedVector(
  name: string,
  built: Built,
  expect: NetworkVectorExpectation,
  host?: NetworkVectorExpectation
): NetworkVector {
  return {
    name,
    method: "eth_signTypedData_v4",
    params: [NETWORK_VECTOR_WALLET, built.payload],
    expect,
    ...(host ? { host } : {}),
    ...(expect.ok && (host === undefined || host.ok)
      ? { digest: built.digest }
      : {}),
  };
}

const ok = (title: string): NetworkVectorExpectation => ({ ok: true, title });
const refused = (
  problem: Extract<NetworkVectorExpectation, { ok: false }>["problem"]
): NetworkVectorExpectation => ({ ok: false, problem });

const grant = (
  overrides: {
    ops?: readonly number[];
    feeBudget?: bigint;
    expiresAtMs?: number;
  } = {}
) =>
  sessionKeyGrant(PRINCIPAL, wallet, {
    keyId: SESSION_KEY_ID,
    publicKeyHex: SESSION_PUBLIC_KEY,
    currencyAsset: CURRENCY,
    feeBudget: overrides.feeBudget ?? 900_000_000_000_000_000n,
    expiresAtMs: overrides.expiresAtMs ?? Number(NOT_BEFORE) + 30 * DAY_MS,
    ops: overrides.ops ?? [0x0102, 0x0606, 0x0608, 0x0701],
  });

const replaceBudget = (
  budgets: unknown,
  index: number,
  change: Body
): unknown[] =>
  (budgets as Body[]).map((budget, at) =>
    at === index ? { ...budget, ...change } : budget
  );

/** Session-key grants each rule refuses. */
function grantRefusals(): NetworkVector[] {
  const refusedGrant = (name: string, body: (body: Body) => Body) =>
    typedVector(name, signed(grant(), { body }), refused("network-rule"));
  const budgetsOf = (body: Body) => body["budgets"] as Body[];
  const aboveRatingCap = ((1n << 59n) + 1n).toString();
  return [
    refusedGrant("grant-rep-budget-above-cap", (body) => ({
      ...body,
      budgets: replaceBudget(body["budgets"], 0, { limit: aboveRatingCap }),
    })),
    refusedGrant("grant-nic-budget-above-cap", (body) => ({
      ...body,
      budgets: replaceBudget(body["budgets"], 1, { limit: aboveRatingCap }),
    })),
    refusedGrant("grant-budgets-out-of-order", (body) => {
      const [rep, nic, fee] = budgetsOf(body);
      return { ...body, budgets: [nic, rep, fee] };
    }),
    refusedGrant("grant-budget-missing", (body) => ({
      ...body,
      budgets: budgetsOf(body).slice(0, 2),
    })),
    refusedGrant("grant-budget-extra", (body) => ({
      ...body,
      budgets: [
        ...budgetsOf(body),
        { kind: "3", assetId: CURRENCY, limit: "1" },
      ],
    })),
    // A fee budget in another asset than $fake6529 (here $6529, ASSET_6529).
    refusedGrant("grant-fee-budget-foreign-asset", (body) => ({
      ...body,
      budgets: replaceBudget(body["budgets"], 2, {
        assetId:
          "0x34c978fe5753ff0a2194f725a939ac51d19e0f2af73cdb90364101112175396d",
      }),
    })),
    refusedGrant("grant-fee-budget-zero-asset", (body) => ({
      ...body,
      budgets: replaceBudget(body["budgets"], 2, { assetId: ZERO_WORD }),
    })),
    refusedGrant("grant-scopes", (body) => ({
      ...body,
      scopes: [{ objectKind: "1", objectId: TARGET }],
    })),
    refusedGrant("grant-flags", (body) => ({ ...body, flags: "1" })),
    refusedGrant("grant-accept-mode", (body) => ({ ...body, acceptMode: "2" })),
    refusedGrant("grant-not-before", (body) => ({ ...body, notBefore: "1" })),
    refusedGrant("grant-wallet-key-type", (body) => ({
      ...body,
      granteeKeyType: "1",
    })),
    refusedGrant("grant-ops-not-ascending", (body) => ({
      ...body,
      ops: ["1793", "258"],
    })),
    refusedGrant("grant-ops-duplicated", (body) => ({
      ...body,
      ops: ["258", "258"],
    })),
    refusedGrant("grant-key-not-32-bytes", (body) => {
      const key: Hex = `0x${"aa".repeat(33)}`;
      return { ...body, granteePublicKey: key, grantee: publicKeyId(2, key) };
    }),
  ];
}

/** Headers each rule refuses (one page-only rule the host has no clock for). */
function headerRefusals(): NetworkVector[] {
  const claim = () => handleClaim(PRINCIPAL, wallet, "newhandle", "");
  const refusedHeader = (name: string, change: Body) =>
    typedVector(
      name,
      signed(claim(), { header: (header) => ({ ...header, ...change }) }),
      refused("network-rule")
    );
  return [
    refusedHeader("header-max-work-above-cap", { maxWork: "6000001" }),
    refusedHeader("header-nonce-lane-above-15", { nonceLane: "16" }),
    refusedHeader("header-auth-ref", { authRef: TARGET }),
    refusedHeader("header-eth-ref-number", { ethRefNumber: "1" }),
    refusedHeader("header-eth-ref-hash", { ethRefHash: TARGET }),
    refusedHeader("header-fee-mode-sponsor-zero", { feeMode: "1" }),
    refusedHeader("header-fee-mode-unknown", { feeMode: "4" }),
    refusedHeader("header-empty-window", { notBefore: EXPIRES_AT.toString() }),
    typedVector(
      "header-extra-field",
      signed(claim(), { header: (header) => ({ ...header, note: "hidden" }) }),
      refused("network-rule"),
      refused("unhashable-typed-data")
    ),
    typedVector(
      "header-starts-far-ahead",
      signed(claim(), {
        notBefore: BigInt(NETWORK_VECTOR_NOW) + 20n * 60_000n,
        expiresAt: BigInt(NETWORK_VECTOR_NOW) + 80n * 60_000n,
      }),
      refused("network-rule"),
      ok("HandleClaim.first")
    ),
  ];
}

/** Bodies each rule refuses. */
function bodyRefusals(): NetworkVector[] {
  const actor = { kind: "wallet", address: wallet } as const;
  const vote = () =>
    voteSet(PRINCIPAL, actor, {
      decisionId: DECISION,
      expectedConfigVersion: 36,
      entryId: ENTRY,
      amount: 1n,
      priorVoteVersion: 0,
      budgetScope: 1,
    });
  const entry = () =>
    submissionCreate(PRINCIPAL, actor, {
      decisionId: DECISION,
      expectedConfigVersion: 36,
      manifestHash: MANIFEST,
      contentCid: CID,
    });
  const entryEdit = () =>
    submissionEdit(PRINCIPAL, actor, {
      entryId: ENTRY,
      expectedVersion: 1,
      manifestHash: MANIFEST,
      contentCid: CID,
    });
  // SUBMISSION_EDIT exists from rule version 17; at an earlier one the chain
  // refuses it at step 1, before it reads the body. Each refused edit below
  // differs from the accepted one in its body alone.
  const rv17 = (signedHeader: Body) => ({ ...signedHeader, ruleVersion: "17" });
  const nic = () =>
    ratingSet(PRINCIPAL, actor, {
      matter: "NIC",
      target: TARGET,
      category: null,
      value: 5n,
      priorVersion: 0,
    });
  const created = { principal: ZERO_WORD, feeMode: 0 };
  const badCid: Hex = `0x00551220${"ab".repeat(32)}`;
  // A two-byte codec varint that isn't minimal (0x80 0x00): the chain refuses
  // it with BAD_CID.
  const wideCid: Hex = `0x0180001220${"ab".repeat(32)}`;
  const rule = refused("network-rule");
  const change = (patch: Body) => (body: Body) => ({ ...body, ...patch });
  return [
    typedVector(
      "profile-document-zero-principal",
      serialize(
        profileDocumentTypedData(NETWORK_VECTOR_ID, ZERO_WORD, 4, DOC_HASH)
      ),
      rule
    ),
    typedVector(
      "profile-document-version-0",
      serialize(
        profileDocumentTypedData(NETWORK_VECTOR_ID, PRINCIPAL, 0, DOC_HASH)
      ),
      rule
    ),
    typedVector(
      "identity-create-legacy-id",
      signed(identityCreate(wallet, "punk6529", null), {
        ...created,
        body: change({ legacyId: `0x01${"00".repeat(15)}` }),
      }),
      rule
    ),
    typedVector(
      "identity-create-bad-cid",
      signed(identityCreate(wallet, "punk6529", null), {
        ...created,
        body: change({ profileDocCid: badCid }),
      }),
      rule
    ),
    typedVector(
      "profile-replace-bad-cid",
      signed(profileReplace(PRINCIPAL, actor, 3, CID), {
        body: change({ docCid: badCid }),
      }),
      rule
    ),
    typedVector(
      "submission-create-zero-manifest",
      signed(entry(), { body: change({ manifestHash: ZERO_WORD }) }),
      rule
    ),
    typedVector(
      "submission-create-bad-cid",
      signed(entry(), { body: change({ contentCid: badCid }) }),
      rule
    ),
    typedVector(
      "submission-create-config-version-0",
      signed(entry(), { body: change({ expectedConfigVersion: "0" }) }),
      rule
    ),
    typedVector(
      "submission-create-cid-varint-not-minimal",
      signed(entry(), { body: change({ contentCid: wideCid }) }),
      rule
    ),
    typedVector(
      "submission-withdraw-version-0",
      signed(
        submissionWithdraw(PRINCIPAL, actor, {
          entryId: ENTRY,
          expectedVersion: 1,
        }),
        { body: change({ expectedVersion: "0" }) }
      ),
      rule
    ),
    typedVector(
      "submission-edit-zero-entry",
      signed(entryEdit(), {
        header: rv17,
        body: change({ entryId: ZERO_WORD }),
      }),
      rule
    ),
    typedVector(
      "submission-edit-version-0",
      signed(entryEdit(), {
        header: rv17,
        body: change({ expectedVersion: "0" }),
      }),
      rule
    ),
    typedVector(
      "submission-edit-zero-manifest",
      signed(entryEdit(), {
        header: rv17,
        body: change({ manifestHash: ZERO_WORD }),
      }),
      rule
    ),
    typedVector(
      "submission-edit-bad-cid",
      signed(entryEdit(), {
        header: rv17,
        body: change({ contentCid: badCid }),
      }),
      rule
    ),
    typedVector(
      "submission-edit-cid-varint-not-minimal",
      signed(entryEdit(), {
        header: rv17,
        body: change({ contentCid: wideCid }),
      }),
      rule
    ),
    typedVector(
      "submission-edit-empty-cid",
      signed(entryEdit(), {
        header: rv17,
        body: change({ contentCid: "0x" }),
      }),
      rule
    ),
    typedVector(
      "submission-edit-cid-35-bytes",
      signed(entryEdit(), {
        header: rv17,
        body: change({ contentCid: `0x01551220${"00".repeat(31)}` }),
      }),
      rule
    ),
    typedVector(
      "vote-budget-scope-0",
      signed(vote(), { body: change({ budgetScope: "0" }) }),
      rule
    ),
    typedVector(
      "vote-budget-scope-3",
      signed(vote(), { body: change({ budgetScope: "3" }) }),
      rule
    ),
    typedVector(
      "vote-config-version-0",
      signed(vote(), { body: change({ expectedConfigVersion: "0" }) }),
      rule
    ),
    typedVector(
      "rating-nic-on-wave",
      signed(nic(), { body: change({ targetKind: "2" }) }),
      rule
    ),
    typedVector(
      "rating-unknown-matter",
      signed(nic(), { body: change({ matter: "3" }) }),
      rule
    ),
    typedVector(
      "rating-rep-named-zero-category",
      signed(
        ratingSet(PRINCIPAL, actor, {
          matter: "REP",
          target: TARGET,
          category: "Art",
          value: 5n,
          priorVersion: 0,
        }),
        { body: change({ category: ZERO_WORD }) }
      ),
      rule
    ),
    typedVector(
      "capability-revoke-cutoff",
      signed(capabilityRevoke(PRINCIPAL, wallet, GRANT, 1), {
        body: change({ p2pSeqCutoff: "1" }),
      }),
      rule
    ),
    typedVector(
      "handle-claim-bad-current",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", "Old Handle")),
      rule
    ),
  ];
}

/**
 * SETTLEMENT_REQUEST (0x0609), as the website writes it
 * (`settlementOps.ts` `settlementRequest`) and the chain's settlement
 * request rules have it: body (decisionId, occurrence, maxEntries),
 * principal zero, the wallet's own key, the decision's settle nonce series
 * and a 10-minute window. The header's series comes from `settleLaneOf`
 * here, not from the builder.
 */
const settle = (decisionId: Hex, occurrence: number, maxEntries: number) =>
  settlementRequest(
    { kind: "wallet", address: wallet },
    {
      decisionId,
      occurrence,
      maxEntries,
      expiresAt: Number(SETTLE_EXPIRES_AT),
    }
  );

const settleHeader = (decisionId: Hex): HeaderOptions => ({
  principal: ZERO_WORD,
  nonceLane: settleLaneOf(decisionId),
  expiresAt: SETTLE_EXPIRES_AT,
  maxWork: 5_800_000n,
});

const usualSettle = () => settle(SETTLE_DECISION, 2, 27);

/** Settles both sides accept. */
function settleAccepted(): NetworkVector[] {
  return [
    typedVector(
      "settlement-request",
      signed(usualSettle(), settleHeader(SETTLE_DECISION)),
      ok("SettlementRequest")
    ),
    typedVector(
      "settlement-request-one-entry",
      signed(
        settle(SETTLE_DECISION_ONE, 0, 1),
        settleHeader(SETTLE_DECISION_ONE)
      ),
      ok("SettlementRequest.one")
    ),
  ];
}

/** Settles each rule refuses. */
function settleRefusals(): NetworkVector[] {
  const usual = usualSettle;
  const rule = refused("network-rule");
  const onLane = (
    name: string,
    nonceLane: number,
    decisionId: Hex = SETTLE_DECISION
  ) =>
    typedVector(
      name,
      signed(settle(decisionId, 2, 27), {
        ...settleHeader(decisionId),
        nonceLane,
      }),
      rule
    );
  const oldLane = mod16SettleLane(MOD16_DECISION);
  const textLane = hexTextSettleLane(HEX_TEXT_DECISION);
  const right = settleLaneOf(SETTLE_DECISION);
  // The lanes in the set other than the decision's own.
  const wrongLanes = SETTLE_LANE_SET.filter((lane) => lane !== right);
  return [
    ...wrongLanes.map((lane) =>
      onLane(`settlement-request-lane-${lane}`, lane)
    ),
    onLane("settlement-request-money-lane-0", 0),
    onLane("settlement-request-safety-lane-8", 8),
    onLane("settlement-request-safety-lane-15", 15),
    ...(oldLane === settleLaneOf(MOD16_DECISION)
      ? []
      : [onLane("settlement-request-lane-by-mod-16", oldLane, MOD16_DECISION)]),
    ...(textLane === settleLaneOf(HEX_TEXT_DECISION)
      ? []
      : [
          onLane(
            "settlement-request-lane-of-hex-text",
            textLane,
            HEX_TEXT_DECISION
          ),
        ]),
    typedVector(
      "settlement-request-for-identity",
      signed(usual(), {
        ...settleHeader(SETTLE_DECISION),
        principal: PRINCIPAL,
      }),
      rule
    ),
    typedVector(
      "settlement-request-zero-decision",
      signed(settle(ZERO_WORD, 0, 1), settleHeader(ZERO_WORD)),
      rule
    ),
    typedVector(
      "settlement-request-no-entries",
      signed(settle(SETTLE_DECISION, 2, 0), settleHeader(SETTLE_DECISION)),
      rule
    ),
    typedVector(
      "settlement-request-session-key",
      signed(usual(), {
        ...settleHeader(SETTLE_DECISION),
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("settle-signer"),
      // 6529 Desktop's reason: the header's key is not the request's wallet.
      refused("wrong-wallet")
    ),
    typedVector(
      "settlement-request-fee-above-cap",
      signed(usual(), {
        ...settleHeader(SETTLE_DECISION),
        maxFee: 10n * 10n ** 18n + 1n,
      }),
      rule
    ),
    typedVector(
      "settlement-request-work-above-cap",
      signed(usual(), {
        ...settleHeader(SETTLE_DECISION),
        maxWork: 6_000_001n,
      }),
      rule
    ),
    typedVector(
      "settlement-request-extra-field",
      signed(usual(), {
        ...settleHeader(SETTLE_DECISION),
        body: (body) => ({ ...body, winner: ENTRY }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

const FAKE6529 = 10n ** 18n;
/** The most one transfer moves: 10,000 $fake6529. */
const TRANSFER_CAP = 10_000n * FAKE6529;
/** $6529 (ASSET_6529), an asset a transfer never names. */
const ASSET_6529: Hex =
  "0x34c978fe5753ff0a2194f725a939ac51d19e0f2af73cdb90364101112175396d";

/**
 * BALANCE_TRANSFER as the website writes it (`fundIdentity`): $fake6529
 * from the wallet's own account (principal zero) to an identity, on lane 0.
 */
const transfer = (amount: bigint = 25n * FAKE6529) =>
  fundIdentity(wallet, PRINCIPAL, CURRENCY, amount);

const TRANSFER_HEADER: HeaderOptions = { principal: ZERO_WORD, feeMode: 0 };

/** Transfers both sides accept. */
function transferAccepted(): NetworkVector[] {
  return [
    typedVector(
      "balance-transfer",
      signed(transfer(), TRANSFER_HEADER),
      ok("BalanceTransfer")
    ),
    typedVector(
      "balance-transfer-one-unit",
      signed(transfer(1n), TRANSFER_HEADER),
      ok("BalanceTransfer")
    ),
    typedVector(
      "balance-transfer-at-cap",
      signed(transfer(TRANSFER_CAP), { ...TRANSFER_HEADER, feeMode: 3 }),
      ok("BalanceTransfer")
    ),
  ];
}

/** Transfers each rule refuses. */
function transferRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const change = (patch: Body) => (body: Body) => ({ ...body, ...patch });
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(transfer(), { ...TRANSFER_HEADER, body: change(patch) }),
      rule
    );
  const refusedHeader = (name: string, options: HeaderOptions) =>
    typedVector(
      name,
      signed(transfer(), { ...TRANSFER_HEADER, ...options }),
      rule
    );
  return [
    refusedBody("balance-transfer-above-cap", {
      amount: (TRANSFER_CAP + 1n).toString(),
    }),
    refusedBody("balance-transfer-zero-amount", { amount: "0" }),
    refusedBody("balance-transfer-other-asset", { assetId: ASSET_6529 }),
    refusedBody("balance-transfer-zero-asset", { assetId: ZERO_WORD }),
    refusedBody("balance-transfer-to-address", {
      recipientKind: "2",
      recipient: walletWord(OTHER_WALLET),
    }),
    refusedBody("balance-transfer-unknown-recipient-kind", {
      recipientKind: "0",
    }),
    refusedBody("balance-transfer-zero-recipient", { recipient: ZERO_WORD }),
    refusedBody("balance-transfer-memo", { memo: TARGET }),
    // From the identity's account: the website moves only the wallet's own.
    refusedHeader("balance-transfer-from-identity", { principal: PRINCIPAL }),
    refusedHeader("balance-transfer-join-lane-1", { nonceLane: 1 }),
    refusedHeader("balance-transfer-settle-lane-4", { nonceLane: 4 }),
    refusedHeader("balance-transfer-safety-lane-8", { nonceLane: 8 }),
    refusedHeader("balance-transfer-fee-above-cap", {
      maxFee: 10n * FAKE6529 + 1n,
    }),
    typedVector(
      "balance-transfer-session-key",
      signed(transfer(), {
        ...TRANSFER_HEADER,
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "balance-transfer-extra-field",
      signed(transfer(), {
        ...TRANSFER_HEADER,
        body: (body) => ({ ...body, note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

/** IDENTITY_REMOVE as the website writes it: the wallet leaves, on lane 0. */
const leave = (leaving: Hex = wallet) =>
  identityRemove(PRINCIPAL, wallet, leaving);

/** A wallet leaving its identity, both sides accept. */
function leaveAccepted(): NetworkVector[] {
  return [
    typedVector("identity-remove", signed(leave()), ok("IdentityRemove")),
    // The address in the signed field may be checksummed: same digest.
    typedVector(
      "identity-remove-checksummed",
      signed(leave(), {
        body: (body) => ({ ...body, wallet: NETWORK_VECTOR_WALLET }),
      }),
      ok("IdentityRemove")
    ),
  ];
}

/** A wallet leaving, each rule refuses. */
function leaveRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  return [
    // Another wallet of the identity: never forwarded.
    typedVector(
      "identity-remove-other-wallet",
      signed(leave(OTHER_WALLET)),
      rule
    ),
    typedVector(
      "identity-remove-zero-wallet",
      signed(leave(), {
        body: (body) => ({ ...body, wallet: `0x${"00".repeat(20)}` }),
      }),
      rule
    ),
    typedVector(
      "identity-remove-no-identity",
      signed(leave(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "identity-remove-join-lane-1",
      signed(leave(), { nonceLane: 1 }),
      rule
    ),
    typedVector(
      "identity-remove-safety-lane-8",
      signed(leave(), { nonceLane: 8 }),
      rule
    ),
    typedVector(
      "identity-remove-session-key",
      signed(leave(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
    typedVector(
      "identity-remove-extra-field",
      signed(leave(), {
        body: (body) => ({ ...body, note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

/**
 * IDENTITY_JOIN, the identity's wallet signing first (`draftJoin`): held on
 * lane 1 with a 23-hour window while the other wallet signs.
 */
const join = (joining: Hex = OTHER_WALLET) =>
  identityJoin(PRINCIPAL, wallet, joining);
const JOIN_HEADER: HeaderOptions = {
  nonceLane: 1,
  expiresAt: NOT_BEFORE + 23n * 3_600_000n,
};

/** Joins both sides accept. */
function joinAccepted(): NetworkVector[] {
  return [
    typedVector(
      "identity-join",
      signed(join(), JOIN_HEADER),
      ok("IdentityJoin")
    ),
  ];
}

/** Joins each rule refuses. */
function joinRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  return [
    // The wallet adding itself.
    typedVector("identity-join-self", signed(join(wallet), JOIN_HEADER), rule),
    typedVector(
      "identity-join-zero-wallet",
      signed(join(), {
        ...JOIN_HEADER,
        body: (body) => ({ ...body, wallet: `0x${"00".repeat(20)}` }),
      }),
      rule
    ),
    typedVector(
      "identity-join-no-identity",
      signed(join(), { ...JOIN_HEADER, principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "identity-join-money-lane-0",
      signed(join(), { ...JOIN_HEADER, nonceLane: 0 }),
      rule
    ),
    typedVector(
      "identity-join-safety-lane-8",
      signed(join(), { ...JOIN_HEADER, nonceLane: 8 }),
      rule
    ),
    // The joining wallet's own signature: the header names the identity's
    // wallet, not the one asked to sign. It signs on 6529.io instead.
    typedVector(
      "identity-join-joiner-signature",
      signed(identityJoin(PRINCIPAL, OTHER_WALLET, wallet), {
        ...JOIN_HEADER,
        keyId: walletWord(OTHER_WALLET),
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "identity-join-session-key",
      signed(join(), {
        ...JOIN_HEADER,
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "identity-join-extra-field",
      signed(join(), {
        ...JOIN_HEADER,
        body: (body) => ({ ...body, note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

/** An address that is no Delegation Center collection. */
const TARGET_ADDRESS: Hex = "0x5555555555555555555555555555555555555555";
const MEMES_COLLECTION: Hex = "0x33fd426905f149f8376e227d0c9d3340aad17af1";
const GRADIENT_COLLECTION: Hex = "0x0c58ef43ff3032005e472cb5709f8908acb00205";
/** NFTDelegation's "never" the page caps an expiry at (the year 3000). */
const MAX_DELEGATION_EXPIRY = 64_060_588_800n;
/** An expiry 30 days after the vectors' clock, in seconds. */
const DELEGATION_EXPIRY = BigInt(NETWORK_VECTOR_NOW / 1000 + 30 * 86_400);

type DelegationFields = Parameters<typeof delegationSet>[2];

const DELEGATION: DelegationFields = {
  collection: MEMES_COLLECTION,
  delegate: OTHER_WALLET,
  useCase: 2,
  tokenId: null,
};

/** DELEGATION_SET as the Delegation Center writes it, on lane 0. */
const setDelegation = (
  principal: Hex | null,
  change: Partial<DelegationFields> = {},
  expiry: bigint = 0n
) => delegationSet(principal, wallet, { ...DELEGATION, ...change }, expiry);

/** DELEGATION_REVOKE: the identity's record unless `record` says otherwise. */
const revokeDelegation = (
  principal: Hex | null,
  record: Partial<Parameters<typeof delegationRevoke>[2]> = {}
) =>
  delegationRevoke(principal, wallet, {
    ...DELEGATION,
    scope: DELEGATION_SCOPE.IDENTITY,
    holder: PRINCIPAL,
    ...record,
  });

const WALLET_RECORD: HeaderOptions = { principal: ZERO_WORD };

/** Delegations both sides accept. */
function delegationAccepted(): NetworkVector[] {
  return [
    typedVector(
      "delegation-set-identity",
      signed(setDelegation(PRINCIPAL)),
      ok("DelegationSet.identity")
    ),
    typedVector(
      "delegation-set-wallet-one-token",
      signed(
        setDelegation(
          null,
          { collection: GRADIENT_COLLECTION, useCase: 5, tokenId: 0n },
          DELEGATION_EXPIRY
        ),
        WALLET_RECORD
      ),
      ok("DelegationSet.wallet")
    ),
    typedVector(
      "delegation-set-expiry-at-cap",
      signed(setDelegation(PRINCIPAL, {}, MAX_DELEGATION_EXPIRY)),
      ok("DelegationSet.identity")
    ),
    typedVector(
      "delegation-revoke-identity",
      signed(revokeDelegation(PRINCIPAL)),
      ok("DelegationRevoke")
    ),
    typedVector(
      "delegation-revoke-own-wallet",
      signed(
        revokeDelegation(null, {
          scope: DELEGATION_SCOPE.WALLET,
          holder: wallet,
        }),
        WALLET_RECORD
      ),
      ok("DelegationRevoke")
    ),
    typedVector(
      "delegation-revoke-identity-wallet-record",
      signed(
        revokeDelegation(PRINCIPAL, {
          scope: DELEGATION_SCOPE.WALLET,
          holder: OTHER_WALLET,
        })
      ),
      ok("DelegationRevoke")
    ),
    // An imported record: any collection, a use case the center no longer offers.
    typedVector(
      "delegation-revoke-imported-record",
      signed(
        revokeDelegation(PRINCIPAL, {
          collection: TARGET_ADDRESS,
          useCase: 500,
        })
      ),
      ok("DelegationRevoke")
    ),
  ];
}

const WAVE_ADMIN_GROUP: Hex = `0x${"41".repeat(32)}`;
const WAVE_DOC_CID: Hex = `0x01551220${"e5".repeat(32)}`;
const NO_GROUP = { groupId: ZERO_WORD, version: 0 };

/**
 * WAVE_POLICY_REPLACE as the website writes it for a moved wave's settings
 * (`settingsOps.ts` `wavePolicyReplace`): the wave's own scope, its three
 * groups as they are, a new wave document, on lane 0. Built with
 * `chainOperation`, field for field as that builder sends it.
 */
const waveSettings = (patch: Body = {}) =>
  chainOperation(
    "WAVE_POLICY_REPLACE",
    "WavePolicyReplace",
    PRINCIPAL,
    { kind: "wallet", address: wallet },
    {
      waveId: WAVE,
      expectedVersion: 1,
      decisionId: null,
      expectedConfigVersion: 0,
      newController: null,
      readGroup: NO_GROUP,
      postGroup: NO_GROUP,
      adminGroup: { groupId: WAVE_ADMIN_GROUP, version: 0 },
      submitGroup: NO_GROUP,
      voteGroup: NO_GROUP,
      metadataCid: WAVE_DOC_CID,
      decision: null,
      ...patch,
    }
  );

/** Wave settings changes both sides accept. */
function waveSettingsAccepted(): NetworkVector[] {
  return [
    typedVector(
      "wave-policy-replace",
      signed(waveSettings()),
      ok("WavePolicyReplace")
    ),
    typedVector(
      "wave-policy-replace-groups-pinned",
      signed(
        waveSettings({
          readGroup: { groupId: TARGET, version: 3 },
          postGroup: { groupId: TARGET, version: 0 },
          expectedVersion: 7,
        })
      ),
      ok("WavePolicyReplace")
    ),
  ];
}

/** Wave settings changes each rule refuses. */
function waveSettingsRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const change = (patch: Body) => (body: Body) => ({ ...body, ...patch });
  const refusedBody = (name: string, patch: Body) =>
    typedVector(name, signed(waveSettings(), { body: change(patch) }), rule);
  const decision = (patch: Body) => (body: Body) => ({
    ...body,
    decision: { ...(body["decision"] as Body), ...patch },
  });
  return [
    refusedBody("wave-policy-replace-zero-wave", { waveId: ZERO_WORD }),
    refusedBody("wave-policy-replace-version-zero", { expectedVersion: "0" }),
    // A decision id alone, with the hub's config version 0.
    refusedBody("wave-policy-replace-decision-id", { decisionId: DECISION }),
    refusedBody("wave-policy-replace-decision-scope", {
      decisionId: DECISION,
      expectedConfigVersion: "1",
    }),
    refusedBody("wave-policy-replace-config-version", {
      expectedConfigVersion: "1",
    }),
    refusedBody("wave-policy-replace-new-controller", {
      newController: TARGET,
    }),
    refusedBody("wave-policy-replace-submit-group", {
      submitGroup: { groupId: TARGET, version: "0" },
    }),
    refusedBody("wave-policy-replace-vote-group", {
      voteGroup: { groupId: ZERO_WORD, version: "1" },
    }),
    refusedBody("wave-policy-replace-empty-document", { metadataCid: "0x" }),
    // A CID with another codec (dag-pb): the website writes raw documents.
    refusedBody("wave-policy-replace-dag-pb-document", {
      metadataCid: `0x01701220${"e5".repeat(32)}`,
    }),
    typedVector(
      "wave-policy-replace-decision-kind",
      signed(waveSettings(), { body: decision({ kind: "1" }) }),
      rule
    ),
    typedVector(
      "wave-policy-replace-decision-rolling",
      signed(waveSettings(), { body: decision({ rolling: true }) }),
      rule
    ),
    typedVector(
      "wave-policy-replace-decision-gaps",
      signed(waveSettings(), { body: decision({ gaps: ["3600000"] }) }),
      rule
    ),
    typedVector(
      "wave-policy-replace-decision-min-vote",
      signed(waveSettings(), { body: decision({ minVote: "-1" }) }),
      rule
    ),
    typedVector(
      "wave-policy-replace-decision-template",
      signed(waveSettings(), {
        body: decision({ outcomeTemplateHash: MANIFEST }),
      }),
      rule
    ),
    typedVector(
      "wave-policy-replace-wallet-account",
      signed(waveSettings(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "wave-policy-replace-join-lane-1",
      signed(waveSettings(), { nonceLane: 1 }),
      rule
    ),
    typedVector(
      "wave-policy-replace-session-key",
      signed(waveSettings(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
  ];
}

/** A waiting change of the identity, by its id (`proposalId`). */
const WAITING_CHANGE: Hex = `0x${"c4".repeat(32)}`;

/**
 * POLICY_CANCEL kind 4 as the identity page writes it (`controlCancel`):
 * the wallet cancels one of its identity's waiting changes, on lane 0.
 */
const cancel = () => controlCancel(PRINCIPAL, wallet, WAITING_CHANGE);

/** Cancels both sides accept. */
function cancelAccepted(): NetworkVector[] {
  return [typedVector("policy-cancel", signed(cancel()), ok("PolicyCancel"))];
}

/** Cancels each rule refuses. */
function cancelRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(cancel(), { body: (body) => ({ ...body, ...patch }) }),
      rule
    );
  return [
    // Signing-rule changes, recoveries and shared-account proposals.
    refusedBody("policy-cancel-kind-1", { kind: "1" }),
    refusedBody("policy-cancel-kind-2", { kind: "2" }),
    refusedBody("policy-cancel-kind-3", { kind: "3" }),
    refusedBody("policy-cancel-zero-proposal", { proposalId: ZERO_WORD }),
    typedVector(
      "policy-cancel-no-identity",
      signed(cancel(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "policy-cancel-join-lane-1",
      signed(cancel(), { nonceLane: 1 }),
      rule
    ),
    typedVector(
      "policy-cancel-safety-lane-8",
      signed(cancel(), { nonceLane: 8 }),
      rule
    ),
    typedVector(
      "policy-cancel-other-wallet-key",
      signed(cancel(), { keyId: walletWord(OTHER_WALLET) }),
      refused("wrong-wallet")
    ),
    typedVector(
      "policy-cancel-session-key",
      signed(cancel(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
    typedVector(
      "policy-cancel-extra-field",
      signed(cancel(), {
        body: (body) => ({ ...body, note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

/** The decision a wave manager pauses, resumes or archives. */
const ADMIN_DECISION: Hex = `0x${"da".repeat(32)}`;
/**
 * When a pause drafted two minutes after the header starts, as the decision
 * page drafts it (`PAUSE_LEAD_MS`): its header expires at that time too.
 */
const PAUSE_START = 1_800_000_220_000;
const PAUSE_HEADER: HeaderOptions = { expiresAt: BigInt(PAUSE_START) };

/**
 * WAVE_PAUSE_SET, WAVE_PAUSE_REMOVE and DECISION_ARCHIVE as the decision
 * page writes them (`decisionOps.ts`), on lane 0.
 */
const pause = () =>
  wavePauseSet(
    PRINCIPAL,
    { kind: "wallet", address: wallet },
    {
      decisionId: ADMIN_DECISION,
      expectedConfigVersion: 4,
      start: PAUSE_START,
    }
  );
const resume = (pauseId = 2, expectedPauseVersion = 1) =>
  wavePauseRemove(
    PRINCIPAL,
    { kind: "wallet", address: wallet },
    { decisionId: ADMIN_DECISION, pauseId, expectedPauseVersion }
  );
const archive = () =>
  decisionArchive(
    PRINCIPAL,
    { kind: "wallet", address: wallet },
    { decisionId: ADMIN_DECISION, expectedConfigVersion: 4 }
  );

/** Pauses, resumes and archives both sides accept. */
function decisionAdminAccepted(): NetworkVector[] {
  return [
    typedVector(
      "wave-pause-set",
      signed(pause(), PAUSE_HEADER),
      ok("WavePauseSet")
    ),
    typedVector("wave-pause-remove", signed(resume()), ok("WavePauseRemove")),
    typedVector(
      "wave-pause-remove-later-version",
      signed(resume(9, 3)),
      ok("WavePauseRemove")
    ),
    typedVector("decision-archive", signed(archive()), ok("DecisionArchive")),
  ];
}

/** The refusals every one of the three shares: identity, lane and key. */
function decisionAdminCommonRefusals(
  name: string,
  built: (options: HeaderOptions) => Built
): NetworkVector[] {
  const rule = refused("network-rule");
  return [
    typedVector(`${name}-no-identity`, built({ principal: ZERO_WORD }), rule),
    typedVector(`${name}-join-lane-1`, built({ nonceLane: 1 }), rule),
    typedVector(`${name}-safety-lane-8`, built({ nonceLane: 8 }), rule),
    typedVector(
      `${name}-session-key`,
      built({ keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
  ];
}

/** Proxy TDH exists from rule version 10 (P65). */
const rv10 = (signedHeader: Body) => ({ ...signedHeader, ruleVersion: "10" });

/** The TDH day at the vectors' clock: a UTC day number. */
const TDH_DAY = Math.floor(NETWORK_VECTOR_NOW / DAY_MS);
const GRANT_B: Hex = `0x${"9b".repeat(32)}`;
const ALL_ONES: Hex = `0x${"ff".repeat(32)}`;

/** A word of one repeated byte, `0x` and 64 hex digits. */
const repeated = (byte: number): Hex =>
  `0x${byte.toString(16).padStart(2, "0").repeat(32)}`;

const identityHolder = (principalId: Hex): PtdhParty => ({
  kind: "identity",
  principalId,
  wallet: null,
});

const walletHolder = (address: Hex): PtdhParty => ({
  kind: "wallet",
  principalId: null,
  wallet: address,
});

/** `count` grant ids, ascending: 0x60…60 upward. */
const grantIds = (count: number): Hex[] =>
  Array.from({ length: count }, (_, index) => repeated(0x60 + index));

/** `count` identities other than the grantor: 0x30…30 upward. */
const identityHolders = (count: number): PtdhParty[] =>
  Array.from({ length: count }, (_, index) =>
    identityHolder(repeated(0x30 + index))
  );

/** One wave's decisions: the scope of the usual grant. */
const ONE_WAVE: GrantScope = {
  flags: 0,
  categories: [],
  repWaves: [],
  waves: [WAVE],
  decisions: [],
};

/**
 * PTDH_GRANT as `ptdhGrantRequest` drafts it: the identity grants 1,000
 * TDH for one wave's decisions to another identity, ending 30 days after
 * the TDH day in force, signed by one of its wallets.
 */
const grantProxyTdh = (input: Partial<PtdhGrantInput> = {}) =>
  ptdhGrantRequest(
    { principal: PRINCIPAL, signer: { kind: "wallet", address: wallet } },
    {
      scope: ONE_WAVE,
      endDay: TDH_DAY + 30,
      tdhDay: TDH_DAY,
      grantees: [identityHolder(TARGET)],
      amounts: [1000n],
      grantorWallets: [wallet],
      ...input,
    }
  );

/**
 * PTDH_REVOKE as `ptdhRevokeRequest` drafts it: an identity's wallet ends
 * grants, or (principal null) a wallet ends grants it holds on its own.
 */
const endProxyTdh = (ids: readonly Hex[], principal: Hex | null = PRINCIPAL) =>
  ptdhRevokeRequest(
    { principal, signer: { kind: "wallet", address: wallet } },
    { grantIds: ids }
  );

function proxyGrantChanges(): NetworkVector[] {
  const expiry = (endDay: number, grantId = GRANT) => ({
    primaryType: "PtdhEndSet",
    request: { body: { grantId, endDay } },
  });
  const rate = (patch: Body = {}) => ({
    primaryType: "PtdhRate",
    request: {
      body: {
        matter: 1,
        targetKind: 1,
        target: TARGET,
        category: repCategoryId("Art"),
        categoryName: "Art",
        value: "-25",
        priorVersion: "1",
        grantId: GRANT,
        ...patch,
      },
    },
  });
  const header = { header: rv10 };
  const bare = { category: ZERO_WORD, categoryName: "" };
  const byWallet = { ...header, principal: ZERO_WORD };
  const rule = refused("network-rule");
  const date = expiry(TDH_DAY + 30);
  return [
    typedVector("ptdh-expiry", signed(date, header), ok("PtdhEndSet")),
    typedVector(
      "ptdh-expiry-wallet",
      signed(expiry(TDH_DAY), byWallet),
      ok("PtdhEndSet")
    ),
    typedVector("ptdh-expiry-zero-day", signed(expiry(0), header), rule),
    typedVector(
      "ptdh-expiry-past",
      signed(expiry(TDH_DAY - 1), header),
      rule,
      ok("PtdhEndSet")
    ),
    typedVector(
      "ptdh-expiry-too-late",
      signed(expiry(TDH_DAY + 367), header),
      rule,
      ok("PtdhEndSet")
    ),
    typedVector(
      "ptdh-expiry-zero-grant",
      signed(expiry(TDH_DAY + 30, ZERO_WORD), header),
      rule
    ),
    typedVector(
      "ptdh-expiry-other-lane",
      signed(date, { ...header, nonceLane: 1 }),
      rule
    ),
    typedVector(
      "ptdh-expiry-session",
      signed(date, { ...header, keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
    typedVector("ptdh-rate-rep", signed(rate(), header), ok("PtdhRate.rep")),
    typedVector(
      "ptdh-rate-nic",
      signed(rate({ ...bare, matter: 2, value: "0" }), byWallet),
      ok("PtdhRate.nic")
    ),
    typedVector(
      "ptdh-rate-wave",
      signed(rate({ targetKind: 2 }), header),
      ok("PtdhRate.waveRep")
    ),
    typedVector(
      "ptdh-rate-wave-bare",
      signed(rate({ ...bare, targetKind: 2 }), byWallet),
      ok("PtdhRate.waveRepNoCategory")
    ),
    typedVector(
      "ptdh-rate-largest",
      signed(rate({ value: String(Number.MAX_SAFE_INTEGER) }), header),
      ok("PtdhRate.rep")
    ),
    typedVector(
      "ptdh-rate-large",
      signed(rate({ value: "9007199254740992" }), header),
      rule
    ),
    typedVector(
      "ptdh-rate-zero-grant",
      signed(rate({ grantId: ZERO_WORD }), header),
      rule
    ),
    typedVector(
      "ptdh-rate-self",
      signed(rate({ target: PRINCIPAL }), header),
      rule
    ),
    typedVector(
      "ptdh-rate-zero-target",
      signed(rate({ target: ZERO_WORD }), header),
      rule
    ),
    typedVector(
      "ptdh-rate-nic-wave",
      signed(rate({ ...bare, targetKind: 2, matter: 2 }), header),
      rule
    ),
    typedVector(
      "ptdh-rate-wrong-category",
      signed(rate({ categoryName: "Music" }), header),
      rule
    ),
    typedVector("ptdh-rate-no-category", signed(rate(bare), header), rule),
    typedVector(
      "ptdh-rate-other-lane",
      signed(rate(), { ...header, nonceLane: 4 }),
      rule
    ),
    typedVector(
      "ptdh-rate-session",
      signed(rate(), { ...header, keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
  ];
}

/** Pauses each rule refuses. */
function pauseRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(pause(), {
        ...PAUSE_HEADER,
        body: (body) => ({ ...body, ...patch }),
      }),
      rule
    );
  return [
    refusedBody("wave-pause-set-zero-decision", { decisionId: ZERO_WORD }),
    refusedBody("wave-pause-set-config-version-zero", {
      expectedConfigVersion: "0",
    }),
    // A change of pause 1, not a new pause.
    refusedBody("wave-pause-set-change", {
      pauseId: "1",
      expectedPauseVersion: "1",
    }),
    // Each of the two on its own.
    refusedBody("wave-pause-set-pause-id", { pauseId: "1" }),
    refusedBody("wave-pause-set-pause-version", { expectedPauseVersion: "1" }),
    refusedBody("wave-pause-set-with-end", {
      end: String(PAUSE_START + 3_600_000),
    }),
    refusedBody("wave-pause-set-reason-holiday", { reason: "2" }),
    // Valid after the pause starts, when the network refuses it.
    typedVector(
      "wave-pause-set-valid-after-start",
      signed(pause(), { expiresAt: BigInt(PAUSE_START + 1) }),
      rule
    ),
    typedVector(
      "wave-pause-set-valid-before-start",
      signed(pause(), { expiresAt: BigInt(PAUSE_START - 1) }),
      rule
    ),
    ...decisionAdminCommonRefusals("wave-pause-set", (options) =>
      signed(pause(), { ...PAUSE_HEADER, ...options })
    ),
  ];
}

/** Grants and ends of grants both sides accept. */
function proxyTdhAccepted(): NetworkVector[] {
  const header = { header: rv10 };
  return [
    typedVector(
      "ptdh-grant",
      signed(grantProxyTdh(), header),
      ok("PtdhGrant.identity")
    ),
    typedVector(
      "ptdh-grant-wallet",
      signed(
        grantProxyTdh({
          scope: { ...ONE_WAVE, flags: 1, waves: [] },
          grantees: [walletHolder(OTHER_WALLET)],
          amounts: [5n],
        }),
        header
      ),
      ok("PtdhGrant.wallet")
    ),
    // REP in two categories and NIC, to two identities and a wallet, an
    // amount each.
    typedVector(
      "ptdh-grant-many",
      signed(
        grantProxyTdh({
          scope: {
            ...ONE_WAVE,
            flags: 2,
            waves: [],
            categories: [repCategoryId("Music"), repCategoryId("Art")],
          },
          grantees: [
            identityHolder(TARGET),
            walletHolder(OTHER_WALLET),
            identityHolder(repeated(0x33)),
          ],
          amounts: [100n, 200n, 300n],
        }),
        header
      ),
      ok("PtdhGrant.many")
    ),
    typedVector(
      "ptdh-grant-most-holders",
      signed(grantProxyTdh({ grantees: identityHolders(20) }), header),
      ok("PtdhGrant.many")
    ),
    typedVector(
      "ptdh-grant-most-holders-with-a-wallet",
      signed(
        grantProxyTdh({
          grantees: [...identityHolders(17), walletHolder(OTHER_WALLET)],
        }),
        header
      ),
      ok("PtdhGrant.many")
    ),
    // Eight ids in all: four waves and four decisions, given out of order.
    typedVector(
      "ptdh-grant-most-scope-items",
      signed(
        grantProxyTdh({
          scope: {
            ...ONE_WAVE,
            waves: [0x08, 0x05, 0x07, 0x06].map(repeated),
            decisions: [0xd4, 0xd1, 0xd3, 0xd2].map(repeated),
          },
        }),
        header
      ),
      ok("PtdhGrant.identity")
    ),
    // Every flag but UNLIMITED: all decisions, REP, NIC and wave REP.
    typedVector(
      "ptdh-grant-every-family",
      signed(
        grantProxyTdh({ scope: { ...ONE_WAVE, flags: 30, waves: [] } }),
        header
      ),
      ok("PtdhGrant.identity")
    ),
    typedVector(
      "ptdh-grant-largest-amount",
      signed(grantProxyTdh({ amounts: [(1n << 64n) - 1n] }), header),
      ok("PtdhGrant.identity")
    ),
    // The latest end day the chain takes, with today's TDH day in force.
    typedVector(
      "ptdh-grant-ends-in-366-days",
      signed(grantProxyTdh({ endDay: TDH_DAY + 366 }), header),
      ok("PtdhGrant.identity")
    ),
    // The earliest, with yesterday's TDH day in force.
    typedVector(
      "ptdh-grant-ends-tomorrow",
      signed(
        grantProxyTdh({ endDay: TDH_DAY + 1, tdhDay: TDH_DAY - 1 }),
        header
      ),
      ok("PtdhGrant.identity")
    ),
    typedVector(
      "ptdh-revoke",
      signed(endProxyTdh([GRANT_B, GRANT]), header),
      ok("PtdhRevoke")
    ),
    typedVector(
      "ptdh-revoke-one",
      signed(endProxyTdh([GRANT]), header),
      ok("PtdhRevoke.one")
    ),
    typedVector(
      "ptdh-revoke-held-by-wallet",
      signed(endProxyTdh([GRANT], null), {
        ...header,
        principal: ZERO_WORD,
      }),
      ok("PtdhRevoke.one")
    ),
    typedVector(
      "ptdh-revoke-most",
      signed(endProxyTdh(grantIds(16)), header),
      ok("PtdhRevoke")
    ),
  ];
}

/** Resumes each rule refuses. */
function resumeRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(resume(), { body: (body) => ({ ...body, ...patch }) }),
      rule
    );
  return [
    refusedBody("wave-pause-remove-zero-decision", { decisionId: ZERO_WORD }),
    refusedBody("wave-pause-remove-pause-zero", { pauseId: "0" }),
    refusedBody("wave-pause-remove-version-zero", {
      expectedPauseVersion: "0",
    }),
    ...decisionAdminCommonRefusals("wave-pause-remove", (options) =>
      signed(resume(), options)
    ),
  ];
}

/** Archives each rule refuses. */
function archiveRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(archive(), { body: (body) => ({ ...body, ...patch }) }),
      rule
    );
  return [
    refusedBody("decision-archive-zero-decision", { decisionId: ZERO_WORD }),
    refusedBody("decision-archive-config-version-zero", {
      expectedConfigVersion: "0",
    }),
    refusedBody("decision-archive-disposition-0", { disposition: "0" }),
    refusedBody("decision-archive-disposition-2", { disposition: "2" }),
    ...decisionAdminCommonRefusals("decision-archive", (options) =>
      signed(archive(), options)
    ),
    typedVector(
      "decision-archive-extra-field",
      signed(archive(), { body: (body) => ({ ...body, note: "hidden" }) }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

/** Grants and ends of grants each rule refuses. */
function proxyTdhRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const grantBody = (name: string, patch: (body: Body) => Body) =>
    typedVector(
      name,
      signed(grantProxyTdh(), { header: rv10, body: patch }),
      rule
    );
  const change = (patch: Body) => (body: Body) => ({ ...body, ...patch });
  const scope = (patch: Body) => (body: Body) => ({
    ...body,
    scope: { ...(body["scope"] as Body), ...patch },
  });
  const holders = (patch: (grantees: Body[]) => Body[]) => (body: Body) => ({
    ...body,
    grantees: patch(body["grantees"] as Body[]),
  });
  const revokeBody = (name: string, ids: readonly Hex[]) =>
    typedVector(
      name,
      signed(endProxyTdh([GRANT]), {
        header: rv10,
        body: change({ grantIds: ids }),
      }),
      rule
    );
  const mostScope = () =>
    grantProxyTdh({
      scope: {
        ...ONE_WAVE,
        waves: [0x05, 0x06, 0x07, 0x08].map(repeated),
        decisions: [0xd1, 0xd2, 0xd3, 0xd4].map(repeated),
      },
    });
  return [
    // Who signs, and on which lane.
    typedVector(
      "ptdh-grant-no-identity",
      signed(grantProxyTdh(), { header: rv10, principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "ptdh-grant-join-lane-1",
      signed(grantProxyTdh(), { header: rv10, nonceLane: 1 }),
      rule
    ),
    typedVector(
      "ptdh-grant-settle-lane-4",
      signed(grantProxyTdh(), { header: rv10, nonceLane: 4 }),
      rule
    ),
    typedVector(
      "ptdh-grant-safety-lane-8",
      signed(grantProxyTdh(), { header: rv10, nonceLane: 8 }),
      rule
    ),
    typedVector(
      "ptdh-grant-session-key",
      signed(grantProxyTdh(), {
        header: rv10,
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "ptdh-grant-other-wallet-key",
      signed(grantProxyTdh(), {
        header: rv10,
        keyId: walletWord(OTHER_WALLET),
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "ptdh-grant-extra-field",
      signed(grantProxyTdh(), {
        header: rv10,
        body: change({ note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
    // What it covers.
    grantBody("ptdh-grant-scope-reserved-flag", scope({ flags: "32" })),
    grantBody("ptdh-grant-scope-empty", scope({ waves: [] })),
    grantBody("ptdh-grant-scope-everything-and-a-wave", scope({ flags: "1" })),
    grantBody(
      "ptdh-grant-scope-everything-and-nic",
      scope({ flags: "3", waves: [] })
    ),
    grantBody(
      "ptdh-grant-scope-all-decisions-and-a-wave",
      scope({ flags: "8" })
    ),
    grantBody(
      "ptdh-grant-scope-all-decisions-and-a-decision",
      scope({ flags: "8", waves: [], decisions: [DECISION] })
    ),
    grantBody(
      "ptdh-grant-scope-rep-and-a-category",
      scope({ flags: "4", categories: [repCategoryId("Art")] })
    ),
    grantBody(
      "ptdh-grant-scope-wave-rep-and-a-wave",
      scope({ flags: "16", repWaves: [WAVE] })
    ),
    grantBody("ptdh-grant-scope-zero-wave", scope({ waves: [ZERO_WORD] })),
    grantBody(
      "ptdh-grant-scope-waves-out-of-order",
      scope({ waves: [repeated(0x06), repeated(0x05)] })
    ),
    grantBody("ptdh-grant-scope-wave-twice", scope({ waves: [WAVE, WAVE] })),
    grantBody(
      "ptdh-grant-scope-every-category",
      scope({ categories: [ALL_ONES] })
    ),
    typedVector(
      "ptdh-grant-scope-nine-items",
      signed(mostScope(), {
        header: rv10,
        body: (body) =>
          scope({
            decisions: [
              ...((body["scope"] as Body)["decisions"] as Hex[]),
              repeated(0xd5),
            ],
          })(body),
      }),
      rule
    ),
    // Who holds it.
    grantBody("ptdh-grant-no-holder", change({ grantees: [] })),
    grantBody(
      "ptdh-grant-holder-kind-3",
      holders(([first]) => [{ ...first, kind: "3" }])
    ),
    grantBody(
      "ptdh-grant-zero-holder",
      holders(([first]) => [{ ...first, id: ZERO_WORD }])
    ),
    grantBody(
      "ptdh-grant-holder-is-the-grantor",
      holders(([first]) => [{ ...first, id: PRINCIPAL }])
    ),
    grantBody(
      "ptdh-grant-holder-is-the-signing-wallet",
      holders(([first]) => [{ ...first, kind: "2", id: walletWord(wallet) }])
    ),
    grantBody(
      "ptdh-grant-wallet-holder-not-an-address",
      holders(([first]) => [{ ...first, kind: "2", id: TARGET }])
    ),
    typedVector(
      "ptdh-grant-holder-named-twice",
      signed(grantProxyTdh({ grantees: identityHolders(2) }), {
        header: rv10,
        body: holders(([first]) => [first ?? {}, first ?? {}]),
      }),
      rule
    ),
    typedVector(
      "ptdh-grant-21-holders",
      signed(grantProxyTdh({ grantees: identityHolders(20) }), {
        header: rv10,
        body: holders((grantees) => [
          ...grantees,
          { ...grantees[0], id: repeated(0x50) },
        ]),
      }),
      rule
    ),
    typedVector(
      "ptdh-grant-19-holders-with-a-wallet",
      signed(
        grantProxyTdh({
          grantees: [...identityHolders(17), walletHolder(OTHER_WALLET)],
        }),
        {
          header: rv10,
          body: holders((grantees) => [
            ...grantees,
            { ...grantees[0], id: repeated(0x50) },
          ]),
        }
      ),
      rule
    ),
    // How much, and until when.
    grantBody("ptdh-grant-amount-0", change({ amounts: ["0"] })),
    grantBody("ptdh-grant-no-amount", change({ amounts: [] })),
    grantBody(
      "ptdh-grant-two-amounts-for-one-holder",
      change({ amounts: ["1000", "1000"] })
    ),
    grantBody("ptdh-grant-end-day-0", change({ endDay: "0" })),
    // The page's clock: the end day has come, or is past the latest the
    // chain takes. The host has no clock.
    typedVector(
      "ptdh-grant-ends-today",
      signed(grantProxyTdh(), {
        header: rv10,
        body: change({ endDay: String(TDH_DAY) }),
      }),
      rule,
      ok("PtdhGrant.identity")
    ),
    typedVector(
      "ptdh-grant-ends-in-367-days",
      signed(grantProxyTdh(), {
        header: rv10,
        body: change({ endDay: String(TDH_DAY + 367) }),
      }),
      rule,
      ok("PtdhGrant.identity")
    ),
    // Ending grants.
    revokeBody("ptdh-revoke-none", []),
    revokeBody("ptdh-revoke-zero-grant", [ZERO_WORD]),
    revokeBody("ptdh-revoke-out-of-order", [GRANT_B, GRANT]),
    revokeBody("ptdh-revoke-grant-twice", [GRANT, GRANT]),
    revokeBody("ptdh-revoke-17-grants", grantIds(17)),
    typedVector(
      "ptdh-revoke-join-lane-1",
      signed(endProxyTdh([GRANT]), { header: rv10, nonceLane: 1 }),
      rule
    ),
    typedVector(
      "ptdh-revoke-safety-lane-8",
      signed(endProxyTdh([GRANT]), { header: rv10, nonceLane: 8 }),
      rule
    ),
    typedVector(
      "ptdh-revoke-session-key",
      signed(endProxyTdh([GRANT]), {
        header: rv10,
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "ptdh-revoke-extra-field",
      signed(endProxyTdh([GRANT]), {
        header: rv10,
        body: change({ note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
  ];
}

/** Delegations each rule refuses. */
function delegationRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const change = (patch: Body) => (body: Body) => ({ ...body, ...patch });
  const refusedSet = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(setDelegation(PRINCIPAL), { body: change(patch) }),
      rule
    );
  const refusedRevoke = (name: string, patch: Body, header?: HeaderOptions) =>
    typedVector(
      name,
      signed(revokeDelegation(PRINCIPAL), { ...header, body: change(patch) }),
      rule
    );
  return [
    refusedSet("delegation-set-other-collection", {
      collection: TARGET_ADDRESS,
    }),
    refusedSet("delegation-set-zero-delegate", {
      delegate: `0x${"00".repeat(20)}`,
    }),
    refusedSet("delegation-set-to-self", {
      delegate: wallet.toLowerCase(),
    }),
    refusedSet("delegation-set-use-case-0", { useCase: "0" }),
    refusedSet("delegation-set-use-case-18", { useCase: "18" }),
    refusedSet("delegation-set-consolidation-999", { useCase: "999" }),
    refusedSet("delegation-set-all-tokens-2", { allTokens: "2" }),
    refusedSet("delegation-set-all-tokens-with-id", {
      tokenId: `0x${"00".repeat(31)}05`,
    }),
    refusedSet("delegation-set-expiry-above-cap", {
      expiry: (MAX_DELEGATION_EXPIRY + 1n).toString(),
    }),
    typedVector(
      "delegation-set-expired",
      signed(setDelegation(PRINCIPAL, {}, BigInt(NETWORK_VECTOR_NOW / 1000))),
      rule,
      // 6529 Desktop has no clock: only the page refuses an expiry that passed.
      ok("DelegationSet.identity")
    ),
    typedVector(
      "delegation-set-join-lane-1",
      signed(setDelegation(PRINCIPAL), { nonceLane: 1 }),
      rule
    ),
    typedVector(
      "delegation-set-session-key",
      signed(setDelegation(PRINCIPAL), {
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "delegation-set-extra-field",
      signed(setDelegation(PRINCIPAL), {
        body: (body) => ({ ...body, note: "hidden" }),
      }),
      rule,
      refused("unhashable-typed-data")
    ),
    // Revokes: who holds the record must match who signs.
    refusedRevoke(
      "delegation-revoke-wallet-scope-1",
      { scope: "1", holder: PRINCIPAL },
      WALLET_RECORD
    ),
    refusedRevoke(
      "delegation-revoke-wallet-other-holder",
      { scope: "2", holder: walletWord(OTHER_WALLET) },
      WALLET_RECORD
    ),
    refusedRevoke("delegation-revoke-other-identity", { holder: TARGET }),
    refusedRevoke("delegation-revoke-holder-not-a-wallet", {
      scope: "2",
      holder: TARGET,
    }),
    refusedRevoke("delegation-revoke-scope-3", { scope: "3" }),
    refusedRevoke("delegation-revoke-zero-collection", {
      collection: `0x${"00".repeat(20)}`,
    }),
    refusedRevoke("delegation-revoke-zero-delegate", {
      delegate: `0x${"00".repeat(20)}`,
    }),
    refusedRevoke("delegation-revoke-use-case-999", { useCase: "999" }),
    refusedRevoke("delegation-revoke-use-case-0", { useCase: "0" }),
    refusedRevoke("delegation-revoke-all-tokens-with-id", {
      tokenId: `0x${"00".repeat(31)}05`,
    }),
    refusedRevoke("delegation-revoke-zero-holder", {
      scope: "2",
      holder: ZERO_WORD,
    }),
    refusedRevoke("delegation-revoke-join-lane-1", {}, { nonceLane: 1 }),
  ];
}

/** keccak256 of the shared PQ vectors' root and first approval key. */
const PQ_ROOT_KEY_HASH: Hex =
  "0xb20745bce9a928b9f3f2c5b9dad83d3f962d585b7e4cc9e8c7269235b4e3b8e3";
const PQ_CONTROL_KEY_HASH: Hex =
  "0x148842eef7b0fb6df7802d6a010d9cd5deb2c7d85f3832566d82e5fd49005fd0";

type PqMessage = Record<string, unknown>;

/**
 * A `PqEnrolment` request for the vector wallet (D258(b)), with `change`
 * applied to the message, domain or types as signed.
 */
function pqEnrolment(
  change: {
    readonly message?: (message: PqMessage) => PqMessage;
    readonly domain?: (domain: Body) => Body;
    readonly types?: (
      fields: readonly { name: string; type: string }[]
    ) => readonly { name: string; type: string }[];
  } = {}
): Built {
  const typed = buildEnrolmentTypedData({
    wallet: NETWORK_VECTOR_WALLET,
    profile: "6529-pq-test-profile-0001",
    key_type: 8,
    root_key_hash: PQ_ROOT_KEY_HASH,
    control_key_hash: PQ_CONTROL_KEY_HASH,
    previous_root_key_hash: ZERO32,
    device_set: deviceSetHash([`0x${"d1".repeat(32)}`, `0x${"d2".repeat(32)}`]),
    nonce: `0x${"4e".repeat(32)}`,
    issued_at: NETWORK_VECTOR_NOW / 1000,
  });
  const fields = typed.types.PqEnrolment;
  return serialize({
    domain: change.domain ? change.domain(typed.domain) : typed.domain,
    types: { PqEnrolment: change.types ? change.types(fields) : fields },
    primaryType: typed.primaryType,
    message: change.message ? change.message(typed.message) : typed.message,
  });
}

/** `PqEnrolment` variants each side refuses, and an operation under its salt. */
function pqEnrolmentRefusals(): NetworkVector[] {
  return [
    typedVector(
      "pq-enrolment-other-wallet",
      pqEnrolment({
        message: (message) => ({ ...message, wallet: OTHER_WALLET }),
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "pq-enrolment-statement",
      pqEnrolment({
        message: (message) => ({
          ...message,
          statement: `${String(message["statement"])} `,
        }),
      }),
      refused("statement-mismatch")
    ),
    typedVector(
      "pq-enrolment-key-type",
      pqEnrolment({ message: (message) => ({ ...message, keyType: 7 }) }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "pq-enrolment-same-keys",
      pqEnrolment({
        message: (message) => ({
          ...message,
          controlKeyHash: message["rootKeyHash"],
        }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "pq-enrolment-previous-root",
      pqEnrolment({
        message: (message) => ({
          ...message,
          previousRootKeyHash: PQ_CONTROL_KEY_HASH,
        }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "pq-enrolment-network-salt",
      pqEnrolment({
        domain: (domain) => ({ ...domain, salt: NETWORK_VECTOR_ID }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "pq-enrolment-chain-id",
      pqEnrolment({ domain: (domain) => ({ ...domain, chainId: 1 }) }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "pq-enrolment-extra-field",
      pqEnrolment({
        types: (fields) => [...fields, { name: "note", type: "string" }],
        message: (message) => ({ ...message, note: "hidden" }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "pre-genesis-salt-operation",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        networkId: PQ_DOMAIN.salt,
      }),
      refused("unknown-typed-data")
    ),
  ];
}

const WALLET_ACTOR = { kind: "wallet", address: wallet } as const;
/** A group the waves pages made, by its chain id. */
const GROUP: Hex = `0x${"6a".repeat(32)}`;
/** The commitment to a group's description document (docClass 6). */
const GROUP_DESCRIPTION: Hex = `0x${"de".repeat(32)}`;
/** The open end of a limit, as the group form writes it (2^53 - 1). */
const OPEN_END = NO_BOUND;
/** The address word of the n-th test wallet, 0x00…0n. */
const nthWallet = (n: number): Hex =>
  addressWord(`0x${n.toString(16).padStart(40, "0")}`);
const LISTED_A = nthWallet(0xa1);
const LISTED_B = nthWallet(0xb2);
const LEFT_OUT = nthWallet(0xc3);

const listed = (...values: readonly Hex[]) =>
  values.map((value) => ({ kind: GroupMemberKind.ADDRESS, value }));

/**
 * A group with limits, as `groupDefinitionOf` maps 6529.io's form: TDH,
 * REP received in one category from one rater, and NIC, each with an open
 * end; two wallets listed and one left out. Given out of order:
 * `groupOps.ts` signs each set in its encoded order.
 */
const LIMITS_GROUP: ChainGroupDefinition = {
  predicateMode: GroupPredicateMode.ALL_CLAUSES,
  clauses: [
    {
      metric: GroupMetric.NIC,
      category: ZERO_WORD,
      rater: ZERO_WORD,
      min: 100n,
      max: OPEN_END,
    },
    {
      metric: GroupMetric.TDH,
      category: ZERO_WORD,
      rater: ZERO_WORD,
      min: 10_000n,
      max: OPEN_END,
    },
    {
      metric: GroupMetric.REP,
      category: repCategoryId("Art"),
      rater: TARGET,
      min: -OPEN_END,
      max: 50n,
    },
  ],
  includes: listed(LISTED_B, LISTED_A),
  excludes: listed(LEFT_OUT),
  defHash: GROUP_DESCRIPTION,
};

/** A group of the wallets listed alone. */
const LIST_GROUP: ChainGroupDefinition = {
  predicateMode: GroupPredicateMode.LIST_ONLY,
  clauses: [],
  includes: listed(LISTED_A, LISTED_B),
  excludes: [],
  defHash: GROUP_DESCRIPTION,
};

/**
 * The most wallets the form lists: 16 in and 16 out, with a TDH limit
 * whose minimum is the open end (a maximum alone).
 */
const FULL_GROUP: ChainGroupDefinition = {
  predicateMode: GroupPredicateMode.ALL_CLAUSES,
  clauses: [
    {
      metric: GroupMetric.TDH,
      category: ZERO_WORD,
      rater: ZERO_WORD,
      min: -OPEN_END,
      max: 5n,
    },
  ],
  includes: listed(...Array.from({ length: 16 }, (_, i) => nthWallet(i + 1))),
  excludes: listed(...Array.from({ length: 16 }, (_, i) => nthWallet(i + 17))),
  defHash: GROUP_DESCRIPTION,
};

/**
 * GROUP_CREATE and GROUP_REPLACE as a moved wave's group editor writes them
 * (`groupWriters.ts` through `groupOps.ts`), on lane 0.
 */
const makeGroup = (definition: ChainGroupDefinition = LIMITS_GROUP) =>
  groupCreate(PRINCIPAL, WALLET_ACTOR, definition);
const changeGroup = (definition: ChainGroupDefinition = LIMITS_GROUP) =>
  groupReplace(PRINCIPAL, WALLET_ACTOR, {
    groupId: GROUP,
    expectedVersion: 2,
    definition,
  });

/** Group changes both sides accept. */
function groupAccepted(): NetworkVector[] {
  return [
    typedVector("group-create", signed(makeGroup()), ok("GroupCreate")),
    typedVector(
      "group-create-list-only",
      signed(makeGroup(LIST_GROUP)),
      ok("GroupCreate")
    ),
    typedVector(
      "group-create-full-lists",
      signed(makeGroup(FULL_GROUP)),
      ok("GroupCreate")
    ),
    typedVector("group-replace", signed(changeGroup()), ok("GroupReplace")),
    typedVector(
      "group-replace-list-only",
      signed(changeGroup(LIST_GROUP)),
      ok("GroupReplace")
    ),
  ];
}

/** A limit as signed, with `patch` over it. */
const limitOf = (metric: number, patch: Body = {}): Body => ({
  metric: String(metric),
  category: ZERO_WORD,
  rater: ZERO_WORD,
  min: "0",
  max: OPEN_END.toString(),
  ...patch,
});

/** A list entry as signed: a wallet's address word (kind 2) by default. */
const memberOf = (value: Hex, kind = 2): Body => ({
  kind: String(kind),
  value,
});

/** Group changes each rule refuses. */
function groupRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const change = (patch: Body) => (body: Body) => ({ ...body, ...patch });
  const refusedCreate = (
    name: string,
    patch: Body,
    definition: ChainGroupDefinition = LIMITS_GROUP
  ) =>
    typedVector(
      name,
      signed(makeGroup(definition), { body: change(patch) }),
      rule
    );
  const refusedReplace = (name: string, patch: Body) =>
    typedVector(name, signed(changeGroup(), { body: change(patch) }), rule);
  const seventeen = (from: number) =>
    Array.from({ length: 17 }, (_, i) => memberOf(nthWallet(from + i)));
  return [
    refusedCreate("group-create-controller", { controller: TARGET }),
    refusedCreate("group-create-visibility-2", { visibility: "2" }),
    refusedCreate("group-create-no-description", { defHash: ZERO_WORD }),
    refusedCreate("group-create-mode-3", { predicateMode: "3" }),
    refusedCreate("group-create-list-only-with-limits", { predicateMode: "1" }),
    refusedCreate(
      "group-create-list-only-nobody",
      { includes: [] },
      LIST_GROUP
    ),
    // Every limit of none holds for everyone: the group would admit anyone.
    refusedCreate("group-create-no-limits", { clauses: [] }),
    refusedCreate("group-create-level-limit", { clauses: [limitOf(4)] }),
    refusedCreate("group-create-metric-0", { clauses: [limitOf(0)] }),
    refusedCreate("group-create-tdh-category", {
      clauses: [limitOf(1, { category: repCategoryId("Art") })],
    }),
    refusedCreate("group-create-nic-rater", {
      clauses: [limitOf(3, { rater: TARGET })],
    }),
    refusedCreate("group-create-rep-rater-without-category", {
      clauses: [limitOf(2, { rater: TARGET })],
    }),
    refusedCreate("group-create-min-above-max", {
      clauses: [limitOf(1, { min: "10", max: "9" })],
    }),
    refusedCreate("group-create-max-past-open-end", {
      clauses: [limitOf(1, { max: (OPEN_END + 1n).toString() })],
    }),
    refusedCreate("group-create-min-past-open-end", {
      clauses: [limitOf(3, { min: (-OPEN_END - 1n).toString() })],
    }),
    refusedCreate("group-create-limits-out-of-order", {
      clauses: [limitOf(2), limitOf(1)],
    }),
    refusedCreate("group-create-limit-twice", {
      clauses: [limitOf(1), limitOf(1, { min: "5" })],
    }),
    refusedCreate("group-create-identity-listed", {
      includes: [memberOf(PRINCIPAL, 1)],
    }),
    refusedCreate("group-create-listed-not-a-wallet", {
      includes: [memberOf(TARGET)],
    }),
    refusedCreate("group-create-zero-wallet-listed", {
      includes: [memberOf(ZERO_WORD)],
    }),
    refusedCreate("group-create-listed-out-of-order", {
      includes: [memberOf(LISTED_B), memberOf(LISTED_A)],
    }),
    refusedCreate("group-create-listed-twice", {
      includes: [memberOf(LISTED_A), memberOf(LISTED_A)],
    }),
    refusedCreate("group-create-listed-and-left-out", {
      excludes: [memberOf(LISTED_A)],
    }),
    refusedCreate("group-create-17-listed", { includes: seventeen(1) }),
    refusedCreate("group-create-17-left-out", { excludes: seventeen(0x40) }),
    typedVector(
      "group-create-no-identity",
      signed(makeGroup(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "group-create-join-lane-1",
      signed(makeGroup(), { nonceLane: 1 }),
      rule
    ),
    typedVector(
      "group-create-session-key",
      signed(makeGroup(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
    refusedReplace("group-replace-zero-group", { groupId: ZERO_WORD }),
    refusedReplace("group-replace-version-0", { expectedVersion: "0" }),
    refusedReplace("group-replace-new-controller", { newController: TARGET }),
    refusedReplace("group-replace-no-description", { defHash: ZERO_WORD }),
    refusedReplace("group-replace-no-limits", { clauses: [] }),
    refusedReplace("group-replace-identity-listed", {
      includes: [memberOf(PRINCIPAL, 1)],
    }),
    typedVector(
      "group-replace-no-identity",
      signed(changeGroup(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "group-replace-safety-lane-8",
      signed(changeGroup(), { nonceLane: 8 }),
      rule
    ),
    typedVector(
      "group-replace-session-key",
      signed(changeGroup(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
  ];
}

/** Another entry, after ENTRY in the set's order. */
const OTHER_ENTRY: Hex = `0x${"e2".repeat(32)}`;
/** The commitment to a moderator's reason document (docClass 4). */
const REASON: Hex = `0x${"4e".repeat(32)}`;

/**
 * MODERATION_DECIDE as an entry's Disqualify writes it
 * (`moderationDisqualify`): one entry of the wave, at the wave's policy
 * version and the entry's version, with the reason's commitment, on lane 0.
 */
const disqualify = () =>
  moderationDisqualify(PRINCIPAL, WALLET_ACTOR, {
    waveId: WAVE,
    policyVersion: 3,
    subjects: [{ entryId: ENTRY, version: 2 }],
    reasonHash: REASON,
  });

/** Disqualifications both sides accept. */
function moderationAccepted(): NetworkVector[] {
  return [
    typedVector(
      "moderation-decide",
      signed(disqualify()),
      ok("ModerationDecide")
    ),
  ];
}

/** Disqualifications each rule refuses. */
function moderationRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(disqualify(), { body: (body) => ({ ...body, ...patch }) }),
      rule
    );
  return [
    refusedBody("moderation-decide-zero-wave", { waveId: ZERO_WORD }),
    refusedBody("moderation-decide-policy-version-0", { policyVersion: "0" }),
    // Actions 2 to 4 are reserved; only disqualifying is written.
    refusedBody("moderation-decide-action-2", { action: "2" }),
    refusedBody("moderation-decide-no-entry", { subjects: [] }),
    // The chain takes up to 16; the website disqualifies one at a time.
    refusedBody("moderation-decide-two-entries", {
      subjects: [
        { subjectId: ENTRY, version: "2" },
        { subjectId: OTHER_ENTRY, version: "1" },
      ],
    }),
    refusedBody("moderation-decide-zero-entry", {
      subjects: [{ subjectId: ZERO_WORD, version: "2" }],
    }),
    refusedBody("moderation-decide-entry-version-0", {
      subjects: [{ subjectId: ENTRY, version: "0" }],
    }),
    refusedBody("moderation-decide-zero-reason", { reasonHash: ZERO_WORD }),
    refusedBody("moderation-decide-until", {
      until: EXPIRES_AT.toString(),
    }),
    typedVector(
      "moderation-decide-no-identity",
      signed(disqualify(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "moderation-decide-safety-lane-8",
      signed(disqualify(), { nonceLane: 8 }),
      rule
    ),
    typedVector(
      "moderation-decide-session-key",
      signed(disqualify(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
  ];
}

/**
 * WAVE_CREATE as Create Wave and New subwave write it (`waveCreate` in
 * `waveCreateOps.ts`, from the website change that makes new waves on the
 * 6529 Network): a chat wave with no controller named, each group following
 * its latest version or none, and the wave's document under a raw CID, on
 * lane 0. Built with `chainOperation`, field for field as that builder
 * sends it.
 */
const newWave = (patch: Body = {}) =>
  chainOperation("WAVE_CREATE", "WaveCreate", PRINCIPAL, WALLET_ACTOR, {
    waveType: 1,
    controller: null,
    readGroup: NO_GROUP,
    postGroup: NO_GROUP,
    adminGroup: NO_GROUP,
    metadataCid: WAVE_DOC_CID,
    ...patch,
  });

/** New waves both sides accept. */
function waveCreateAccepted(): NetworkVector[] {
  return [
    typedVector("wave-create", signed(newWave()), ok("WaveCreate")),
    // Chat off: the post group is the admin group.
    typedVector(
      "wave-create-groups",
      signed(
        newWave({
          readGroup: { groupId: GROUP, version: 0 },
          postGroup: { groupId: WAVE_ADMIN_GROUP, version: 0 },
          adminGroup: { groupId: WAVE_ADMIN_GROUP, version: 0 },
        })
      ),
      ok("WaveCreate")
    ),
  ];
}

/** New waves each rule refuses. */
function waveCreateRefusals(): NetworkVector[] {
  const rule = refused("network-rule");
  const refusedBody = (name: string, patch: Body) =>
    typedVector(
      name,
      signed(newWave(), { body: (body) => ({ ...body, ...patch }) }),
      rule
    );
  return [
    refusedBody("wave-create-type-2", { waveType: "2" }),
    refusedBody("wave-create-controller", { controller: TARGET }),
    // The website's groups follow their latest version.
    refusedBody("wave-create-pinned-group", {
      readGroup: { groupId: GROUP, version: "3" },
    }),
    refusedBody("wave-create-version-of-no-group", {
      adminGroup: { groupId: ZERO_WORD, version: "1" },
    }),
    refusedBody("wave-create-empty-document", { metadataCid: "0x" }),
    // A CID with another codec (dag-pb): the website writes raw documents.
    refusedBody("wave-create-dag-pb-document", {
      metadataCid: `0x01701220${"e5".repeat(32)}`,
    }),
    typedVector(
      "wave-create-no-identity",
      signed(newWave(), { principal: ZERO_WORD }),
      rule
    ),
    typedVector(
      "wave-create-join-lane-1",
      signed(newWave(), { nonceLane: 1 }),
      rule
    ),
    typedVector(
      "wave-create-session-key",
      signed(newWave(), { keyType: 2, keyId: SESSION_KEY_ID }),
      refused("wrong-wallet")
    ),
  ];
}

/** Every shared vector, accepted ones first. */
export function buildNetworkVectors(): readonly NetworkVector[] {
  const created = { principal: ZERO_WORD, feeMode: 0 };
  const document = profileDocumentTypedData(
    NETWORK_VECTOR_ID,
    PRINCIPAL,
    4,
    DOC_HASH
  );
  const drip = dripMessage(wallet);
  return [
    typedVector(
      "identity-create",
      signed(identityCreate(wallet, "punk6529", null), created),
      ok("IdentityCreate")
    ),
    typedVector(
      "identity-create-no-handle",
      signed(identityCreate(wallet, "", null), created),
      ok("IdentityCreate.noHandle")
    ),
    typedVector(
      "handle-claim",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", "oldhandle")),
      ok("HandleClaim")
    ),
    typedVector(
      "handle-claim-first",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", "")),
      ok("HandleClaim.first")
    ),
    typedVector(
      "profile-replace",
      signed(
        profileReplace(PRINCIPAL, { kind: "wallet", address: wallet }, 3, CID)
      ),
      ok("ProfileReplace")
    ),
    typedVector("profile-document", serialize(document), ok("ProfileDocument")),
    typedVector(
      "rating-rep",
      signed(
        ratingSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            matter: "REP",
            target: TARGET,
            category: "Art",
            value: 500n,
            priorVersion: 2,
          }
        )
      ),
      ok("RatingSet.rep")
    ),
    typedVector(
      "rating-nic-negative",
      signed(
        ratingSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            matter: "NIC",
            target: TARGET,
            category: null,
            value: -250n,
            priorVersion: 0,
          }
        )
      ),
      ok("RatingSet.nic")
    ),
    typedVector(
      "rating-wave-rep",
      signed(
        waveRatingSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            waveId: WAVE,
            category: "Memes",
            value: 10n,
            priorVersion: 0,
          }
        )
      ),
      ok("RatingSet.waveRep")
    ),
    typedVector(
      "rating-wave-rep-uncategorised",
      signed(
        waveRatingSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            waveId: WAVE,
            category: "",
            value: 10n,
            priorVersion: 1,
          }
        )
      ),
      ok("RatingSet.waveRepNoCategory")
    ),
    typedVector("capability-grant", signed(grant()), ok("CapabilityGrant")),
    typedVector(
      "capability-grant-identity-ops",
      signed(grant({ ops: [0x0102, 0x0701] })),
      ok("CapabilityGrant")
    ),
    typedVector(
      "capability-revoke",
      signed(capabilityRevoke(PRINCIPAL, wallet, GRANT, 1)),
      ok("CapabilityRevoke")
    ),
    typedVector(
      "vote-set",
      signed(
        voteSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            decisionId: DECISION,
            expectedConfigVersion: 36,
            entryId: ENTRY,
            amount: 1_000n,
            priorVoteVersion: 0,
            budgetScope: 1,
          }
        )
      ),
      ok("VoteSet")
    ),
    typedVector(
      "poll-ballot-set",
      signed(
        pollBallotSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            pollId: POLL,
            selection: 0b101,
            priorVersion: 0,
            wallet: OTHER_WALLET,
          }
        )
      ),
      ok("PollBallotSet")
    ),
    typedVector(
      "submission-create",
      signed(
        submissionCreate(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            decisionId: DECISION,
            expectedConfigVersion: 36,
            manifestHash: MANIFEST,
            contentCid: CID,
          }
        )
      ),
      ok("SubmissionCreate")
    ),
    typedVector(
      "submission-withdraw",
      signed(
        submissionWithdraw(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            entryId: ENTRY,
            expectedVersion: 1,
          }
        )
      ),
      ok("SubmissionWithdraw")
    ),
    typedVector(
      "submission-edit",
      signed(
        submissionEdit(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            entryId: ENTRY,
            expectedVersion: 1,
            manifestHash: MANIFEST,
            contentCid: CID,
          }
        ),
        // SUBMISSION_EDIT exists from rule version 17.
        { header: (signedHeader) => ({ ...signedHeader, ruleVersion: "17" }) }
      ),
      ok("SubmissionEdit")
    ),
    typedVector(
      "submission-edit-largest-version",
      signed(
        submissionEdit(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            entryId: ENTRY,
            expectedVersion: 1,
            manifestHash: MANIFEST,
            contentCid: CID,
          }
        ),
        {
          header: (signedHeader) => ({ ...signedHeader, ruleVersion: "17" }),
          body: (body) => ({ ...body, expectedVersion: "4294967295" }),
        }
      ),
      ok("SubmissionEdit")
    ),
    ...settleAccepted(),
    ...transferAccepted(),
    ...leaveAccepted(),
    ...joinAccepted(),
    ...delegationAccepted(),
    ...waveSettingsAccepted(),
    ...cancelAccepted(),
    ...decisionAdminAccepted(),
    ...groupAccepted(),
    ...moderationAccepted(),
    ...waveCreateAccepted(),
    ...proxyTdhAccepted(),
    {
      name: "fee-drip",
      method: "personal_sign",
      params: [stringToHex(drip), NETWORK_VECTOR_WALLET],
      expect: ok("networkDrip"),
    },
    typedVector("pq-enrolment", pqEnrolment(), ok("pqEnrolment")),
    // Refused on both sides.
    typedVector(
      "other-network",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        networkId: OTHER_NETWORK_ID,
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "session-key-header",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        keyType: 2,
        keyId: SESSION_KEY_ID,
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "other-wallet-key",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        keyId: walletWord(OTHER_WALLET),
      }),
      refused("wrong-wallet")
    ),
    typedVector(
      "tip",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), { tipPerRU: 1n }),
      refused("network-rule")
    ),
    typedVector(
      "fee-above-cap",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        maxFee: 10n * 10n ** 18n + 1n,
      }),
      refused("network-rule")
    ),
    typedVector(
      "fee-at-cap",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        maxFee: 10n * 10n ** 18n,
      }),
      ok("HandleClaim.first")
    ),
    typedVector(
      "sponsored-fee",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        feeMode: 2,
        sponsorRef: TARGET,
      }),
      refused("network-rule")
    ),
    typedVector(
      "window-too-long",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        expiresAt: NOT_BEFORE + 86_400_001n,
      }),
      refused("network-rule")
    ),
    typedVector(
      "expired-header",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        notBefore: NOT_BEFORE - 3_600_000n,
        expiresAt: NOT_BEFORE,
      }),
      refused("network-rule"),
      ok("HandleClaim.first")
    ),
    typedVector(
      "create-with-principal",
      signed(identityCreate(wallet, "punk6529", null)),
      refused("network-rule")
    ),
    typedVector(
      "bad-handle",
      signed(handleClaim(PRINCIPAL, wallet, "Not A Handle", "")),
      refused("network-rule")
    ),
    typedVector(
      "category-id-mismatch",
      signed(
        ratingSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            matter: "REP",
            target: TARGET,
            category: "Art",
            value: 5n,
            priorVersion: 0,
          }
        ),
        { body: (body) => ({ ...body, category: repCategoryId("Music") }) }
      ),
      refused("network-rule")
    ),
    typedVector(
      "rate-self",
      signed(
        ratingSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            matter: "NIC",
            target: PRINCIPAL,
            category: null,
            value: 5n,
            priorVersion: 0,
          }
        )
      ),
      refused("network-rule")
    ),
    typedVector(
      "grant-transfer-op",
      signed(grant({ ops: [0x0102, 0x0901] })),
      refused("network-rule")
    ),
    typedVector(
      "grant-fee-budget-above-cap",
      signed(grant({ feeBudget: 100n * 10n ** 18n + 1n })),
      refused("network-rule")
    ),
    typedVector(
      "grant-too-long",
      signed(grant({ expiresAtMs: Number(EXPIRES_AT) + 31 * DAY_MS + 1 })),
      refused("network-rule")
    ),
    typedVector(
      "grant-other-key",
      signed(grant(), {
        body: (body) => ({ ...body, grantee: `0x${"77".repeat(32)}` }),
      }),
      refused("network-rule")
    ),
    typedVector(
      "vote-extra-field",
      signed(
        voteSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            decisionId: DECISION,
            expectedConfigVersion: 36,
            entryId: ENTRY,
            amount: 1n,
            priorVoteVersion: 0,
            budgetScope: 1,
          }
        ),
        { body: (body) => ({ ...body, note: "hidden" }) }
      ),
      refused("network-rule"),
      refused("unhashable-typed-data")
    ),
    typedVector(
      "poll-no-option",
      signed(
        pollBallotSet(
          PRINCIPAL,
          { kind: "wallet", address: wallet },
          {
            pollId: POLL,
            selection: 1,
            priorVersion: 0,
            wallet: OTHER_WALLET,
          }
        ),
        { body: (body) => ({ ...body, selection: "0" }) }
      ),
      refused("network-rule")
    ),
    // Grant rules.
    ...grantRefusals(),
    // Header rules.
    ...headerRefusals(),
    // Domain rules.
    typedVector(
      "domain-with-chain-id",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        domain: (domain) => ({ ...domain, chainId: 1 }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "domain-with-verifying-contract",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        domain: (domain) => ({ ...domain, verifyingContract: OTHER_WALLET }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "domain-upper-case-salt",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        domain: (domain) => ({
          ...domain,
          salt: `0x${NETWORK_VECTOR_ID.slice(2).toUpperCase()}`,
        }),
      }),
      refused("unknown-typed-data")
    ),
    typedVector(
      "domain-type-mismatch",
      signed(handleClaim(PRINCIPAL, wallet, "newhandle", ""), {
        domainType: [
          { name: "name", type: "string" },
          { name: "salt", type: "bytes32" },
        ],
      }),
      refused("unknown-typed-data"),
      refused("unhashable-typed-data")
    ),
    // Body rules.
    ...bodyRefusals(),
    // Settle rules (nonce lane, principal, decision, entries).
    ...settleRefusals(),
    // Transfer rules (asset, recipient, memo, amount, account, lane).
    ...transferRefusals(),
    // Leave rules (only the signing wallet, for an identity, lane 0).
    ...leaveRefusals(),
    // Join rules (another non-zero wallet, the identity's wallet first, lane 1).
    ...joinRefusals(),
    // Delegation rules (collections, use cases, tokens, expiry, holder, lane).
    ...delegationRefusals(),
    // Wave settings rules (the wave's own scope, a raw document CID, lane 0).
    ...waveSettingsRefusals(),
    // Cancel rules (kind 4, a non-zero change, for an identity, lane 0).
    ...cancelRefusals(),
    // Decision pause, resume and archive rules (the website's shape, lane 0).
    ...pauseRefusals(),
    ...resumeRefusals(),
    ...archiveRefusals(),
    // Group rules (public, described, the form's limits and lists, lane 0).
    ...groupRefusals(),
    // Disqualify rules (one entry, action 1, a reason, no end, lane 0).
    ...moderationRefusals(),
    // New wave rules (chat, no controller, latest-version groups, a raw
    // document CID, lane 0).
    ...waveCreateRefusals(),
    // Proxy TDH rules (scope, holders, amounts, end day, grant ids, lane 0).
    ...proxyTdhRefusals(),
    ...proxyGrantChanges(),
    {
      name: "fee-drip-other-wallet",
      method: "personal_sign",
      params: [stringToHex(dripMessage(OTHER_WALLET)), NETWORK_VECTOR_WALLET],
      expect: refused("unknown-message"),
    },
    {
      name: "fee-drip-checksummed",
      method: "personal_sign",
      params: [
        stringToHex(
          `${drip.slice(0, drip.lastIndexOf(" ") + 1)}${NETWORK_VECTOR_WALLET}`
        ),
        NETWORK_VECTOR_WALLET,
      ],
      expect: refused("unknown-message"),
    },
    ...pqEnrolmentRefusals(),
  ];
}
