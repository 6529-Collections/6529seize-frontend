import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { LaterOpType, OpType } from "@/lib/chain/codec/ops";
import type { CapabilityGrantBody } from "@/lib/chain/codec/ops";
import type {
  CapabilityAcceptBody,
  CapabilityRevokeBody,
} from "@/lib/chain/codec/walletOps";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";
import type { Say } from "@/lib/chain-transactions/send";

import { refusalWords } from "./refusals";

/**
 * The permissions an identity gives keys (CAPABILITY_GRANT, _ACCEPT and
 * _REVOKE) as the 6529 chain holds and judges them. Every grant the chain
 * runs today goes to a key: a wallet's address (key type 1) or an app's or
 * device's own key (key type 2), which it enrolls as one of the identity's
 * session keys (chain-exec `grant.rs`). GET /v1/identities/{p}/keys lists
 * those keys, each with the grant it acts under (chain-api `keys.rs`).
 */

/** A grant's state (chain-exec `Capability`), as the read names it. */
export type GrantStatus =
  | "offered"
  | "active"
  | "rejected"
  | "revoked"
  | "expired"
  | "unknown";

/** One of a grant's spending limits, with what is spent and left. */
export interface GrantBudget {
  readonly kind: number;
  readonly assetId: Hex;
  readonly limit: bigint;
  readonly spent: bigint;
  readonly left: bigint;
}

export interface GrantRead {
  readonly grantId: Hex;
  readonly version: number;
  readonly grantor: Hex;
  readonly granteeKind: number;
  readonly grantee: Hex;
  readonly ops: readonly number[];
  readonly flags: number;
  readonly budgets: readonly GrantBudget[];
  readonly notBefore: number;
  readonly expiresAt: number;
  readonly status: GrantStatus;
  /** In force at the read's time: started, not ended, and offered or active. */
  readonly live: boolean;
  readonly createdHeight: number;
}

/** A key the identity enrolled, and the grant it acts under. */
export interface SessionKeyRead {
  readonly keyId: Hex;
  readonly keyType: number;
  readonly status: "active" | "revoked" | "unknown";
  /** Null when the grant's record is gone. */
  readonly grant: GrantRead | null;
}

export interface IdentityKeysRead {
  readonly principalId: Hex;
  readonly timeMs: number;
  readonly keys: readonly SessionKeyRead[];
  /** The list stops at the route's limit: there are more keys than it holds. */
  readonly more: boolean;
}

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const WORD = /^0x[0-9a-fA-F]{64}$/;

const word = (value: unknown): Hex | null =>
  typeof value === "string" && WORD.test(value)
    ? (value.toLowerCase() as Hex)
    : null;

const whole = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

const digits = (value: unknown): value is string =>
  typeof value === "string" && /^\d+$/.test(value);

const GRANT_STATUSES: readonly GrantStatus[] = [
  "offered",
  "active",
  "rejected",
  "revoked",
  "expired",
];

function budgetOf(value: unknown): GrantBudget | null {
  if (!isRecord(value) || !whole(value["kind"])) {
    return null;
  }
  const assetId = word(value["assetId"]);
  const { limit, spent, left } = value;
  if (assetId === null || !digits(limit) || !digits(spent) || !digits(left)) {
    return null;
  }
  return {
    kind: value["kind"],
    assetId,
    limit: BigInt(limit),
    spent: BigInt(spent),
    left: BigInt(left),
  };
}

/** A grant as `grant_json` writes it; null if any part doesn't read. */
export function grantOf(value: unknown): GrantRead | null {
  if (!isRecord(value)) {
    return null;
  }
  const grantId = word(value["grantId"]);
  const grantor = word(value["grantor"]);
  const grantee = word(value["grantee"]);
  const ops = value["ops"];
  const budgets = Array.isArray(value["budgets"])
    ? value["budgets"].map(budgetOf)
    : null;
  const status = value["status"];
  if (
    grantId === null ||
    grantor === null ||
    grantee === null ||
    !whole(value["version"]) ||
    !whole(value["granteeKind"]) ||
    !whole(value["flags"]) ||
    !Array.isArray(ops) ||
    !ops.every(whole) ||
    budgets === null ||
    budgets.some((b) => b === null) ||
    !whole(value["notBefore"]) ||
    !whole(value["expiresAt"]) ||
    typeof value["live"] !== "boolean" ||
    !whole(value["createdHeight"])
  ) {
    return null;
  }
  return {
    grantId,
    version: value["version"],
    grantor,
    granteeKind: value["granteeKind"],
    grantee,
    ops,
    flags: value["flags"],
    budgets: budgets as GrantBudget[],
    notBefore: value["notBefore"],
    expiresAt: value["expiresAt"],
    status: GRANT_STATUSES.find((s) => s === status) ?? "unknown",
    live: value["live"],
    createdHeight: value["createdHeight"],
  };
}

function sessionKeyOf(value: unknown): SessionKeyRead | null {
  if (!isRecord(value)) {
    return null;
  }
  const keyId = word(value["keyId"]);
  const raw = value["grant"];
  const grant = raw === null ? null : grantOf(raw);
  const status = value["status"];
  if (
    keyId === null ||
    !whole(value["keyType"]) ||
    (raw !== null && grant === null)
  ) {
    return null;
  }
  return {
    keyId,
    keyType: value["keyType"],
    status: status === "active" || status === "revoked" ? status : "unknown",
    grant,
  };
}

/** The answer of GET /v1/identities/{p}/keys; null if any part doesn't read. */
export function identityKeysOf(data: unknown): IdentityKeysRead | null {
  if (!isRecord(data) || !Array.isArray(data["keys"])) {
    return null;
  }
  const principalId = word(data["principalId"]);
  const keys = data["keys"].map(sessionKeyOf);
  if (
    principalId === null ||
    !whole(data["timeMs"]) ||
    typeof data["more"] !== "boolean" ||
    keys.some((k) => k === null)
  ) {
    return null;
  }
  return {
    principalId,
    timeMs: data["timeMs"],
    keys: keys as SessionKeyRead[],
    more: data["more"],
  };
}

/**
 * An identity's keys and their grants at the head: null for an id with no
 * identity (404); "unknown" when the node can't answer or the answer
 * doesn't read.
 */
export async function readIdentityKeys(
  principalId: Hex,
  signal?: AbortSignal
): Promise<IdentityKeysRead | null | "unknown"> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/identities/${principalId.toLowerCase()}/keys`,
      { signal, query: { at: "head" }, nullOn404: true }
    );
    return data === null ? null : (identityKeysOf(data) ?? "unknown");
  } catch {
    return "unknown";
  }
}

/** A grant as its state record holds it: what a person accepting it sees. */
export interface GrantOffer {
  /** The version an answer names, so the chain refuses it if it changed. */
  readonly version: number;
  /** The identity that gave it. */
  readonly grantor: Hex;
  /** The kinds of transaction it covers, by their codes. */
  readonly ops: readonly number[];
  readonly notBefore: number;
  readonly expiresAt: number;
}

/** A record's integer: a JSON number to 32 bits, a decimal string past. */
const recordInt = (value: unknown): number | null => {
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return whole(n) ? n : null;
};

/**
 * A grant's state record (`Capability[grantId]`, chain-exec
 * `typed::accounts`) as chain-api `json.rs` writes its fields; null if
 * any part a person is shown doesn't read.
 */
export function grantOfferOf(fields: unknown): GrantOffer | null {
  if (!isRecord(fields)) {
    return null;
  }
  const version = recordInt(fields["version"]);
  const grantor = word(fields["grantor"]);
  const ops = fields["ops"];
  const notBefore = recordInt(fields["notBefore"]);
  const expiresAt = recordInt(fields["expiresAt"]);
  if (
    version === null ||
    grantor === null ||
    !Array.isArray(ops) ||
    !ops.every(whole) ||
    notBefore === null ||
    expiresAt === null
  ) {
    return null;
  }
  return { version, grantor, ops, notBefore, expiresAt };
}

/** The family of a grant's state record (`Capability`, 0x0301). */
const CAPABILITY_FAMILY = "0301";

/**
 * The grant with this id, read whole at the head: null for none;
 * "unknown" when the node can't answer or the record doesn't read.
 */
export async function readGrantOffer(
  grantId: Hex,
  signal?: AbortSignal
): Promise<GrantOffer | null | "unknown"> {
  const id = word(grantId);
  if (id === null) {
    return "unknown";
  }
  try {
    const record = await chainGateway.getState(
      `0x${CAPABILITY_FAMILY}${id.slice(2)}`,
      signal
    );
    return record.valueFields === null
      ? null
      : (grantOfferOf(record.valueFields) ?? "unknown");
  } catch {
    return "unknown";
  }
}

/** A grant the chain would still end: offered or active (`revoke`'s check 4). */
const endable = (grant: GrantRead): boolean =>
  grant.status === "offered" || grant.status === "active";

/** A key and the grant it acts under. */
interface KeyGrant {
  readonly keyId: Hex;
  readonly keyType: number;
  readonly grant: GrantRead;
}

/**
 * The grants this identity gave that it can still take back, newest
 * first. A grant past its end date is still active until it is taken
 * back, and its key still counts toward the identity's keys.
 */
export function revocableGrants(keys: IdentityKeysRead): readonly KeyGrant[] {
  const principal = keys.principalId.toLowerCase();
  return keys.keys
    .flatMap(({ keyId, keyType, grant }) =>
      grant === null ? [] : [{ keyId, keyType, grant }]
    )
    .filter(({ grant }) => grant.grantor === principal && endable(grant))
    .sort((a, b) => b.grant.createdHeight - a.grant.createdHeight);
}

/** What a picked grant fills in: CAPABILITY_REVOKE's body. */
export const capabilityRevokePrefill = (
  grant: GrantRead
): CapabilityRevokeBody => ({
  grantId: grant.grantId,
  expectedVersion: grant.version,
  // Only a merge's revocation names a cutoff (`ops.rs` step 6).
  p2pSeqCutoff: 0n,
});

// ------------------------------------------------------------ guards

/** The record's words for a refusal of `op`, as a line that refuses. */
const refused = (op: string, name: string): Say => ({
  tone: "bad",
  key: refusalWords(op, name),
});

/**
 * CAPABILITY_REVOKE as the chain judges it (chain-exec `grant.rs`
 * `revoke`), by the chain's names: this identity gave the grant
 * (NOT_AUTHORIZED_FOR_OBJECT), it is still at the version the signer saw
 * (STALE_VERSION), and it is offered or active (GRANT_NOT_LIVE).
 *
 * The read lists each key's latest grant. A grant it doesn't list, while
 * the list is whole, is NOT_LISTED: none at all, an earlier one that has
 * ended, or another identity's. The chain refuses each, under three names,
 * so the page says the one thing they share. Past the list's limit the
 * chain decides.
 */
export function capabilityRevokeProblem(
  body: Pick<CapabilityRevokeBody, "grantId" | "expectedVersion">,
  keys: IdentityKeysRead
): string | null {
  const id = body.grantId.toLowerCase();
  const grant =
    keys.keys.find((key) => key.grant?.grantId === id)?.grant ?? null;
  if (grant === null) {
    return keys.more ? null : "NOT_LISTED";
  }
  if (grant.grantor !== keys.principalId.toLowerCase()) {
    return "NOT_AUTHORIZED_FOR_OBJECT";
  }
  if (grant.version !== body.expectedVersion) {
    return "STALE_VERSION";
  }
  return endable(grant) ? null : "GRANT_NOT_LIVE";
}

export function capabilityRevokeGuard(
  body: Pick<CapabilityRevokeBody, "grantId" | "expectedVersion">,
  keys: IdentityKeysRead
): Say | null {
  const problem = capabilityRevokeProblem(body, keys);
  if (problem === "NOT_LISTED") {
    return { tone: "bad", key: "transactions.do.permitEnd.notListed" };
  }
  return problem === null ? null : refused("CAPABILITY_REVOKE", problem);
}

/** The most session keys an identity holds (rule set `maxSessionKeys`). */
const MAX_SESSION_KEYS = 64;
/** The longest a key's grant may run (rule set `maxSessionLifetimeMs`). */
export const MAX_GRANT_MS = 365 * 86_400_000;

/** CAPABILITY_GRANT's grantee kinds and key types (chain-tx `ops.rs`). */
const GRANTEE_KEY = 1;
const KEY_TYPE_WALLET = 1;

/** The budget kinds every rule set takes (`budget_kinds`), and the fee's. */
const BUDGET = { REP: 1, NIC: 2, ASSET: 3, FEE: 4 } as const;
const ZERO_WORD = `0x${"00".repeat(32)}`;

/**
 * Kinds of transaction no grant may list (`ops.rs`, step 6: the wallet's
 * own four), and PTDH_GRANT, which only a wallet signs; and those that
 * rate, which need a REP or NIC limit to spend.
 */
const WALLET_ONLY: ReadonlySet<number> = new Set([
  OpType.IDENTITY_CREATE,
  OpType.ACCOUNT_CONTROL_CHANGE,
  OpType.CAPABILITY_GRANT,
  OpType.NONCE_SKIP,
  OpType.PTDH_GRANT,
]);
const RATES: ReadonlySet<number> = new Set([
  OpType.RATING_SET,
  LaterOpType.PTDH_RATE,
]);

/** The do screen's words for a grant the chain would refuse as it stands. */
const GRANT_WORDS = {
  identity: "transactions.do.permit.refused.identity",
  walletOnly: "transactions.do.permit.refused.walletOnly",
  payments: "transactions.do.permit.refused.payments",
  feeLimit: "transactions.do.permit.refused.feeLimit",
  ratingLimit: "transactions.do.permit.refused.ratingLimit",
  limits: "transactions.do.permit.refused.limits",
  ended: "transactions.do.permit.refused.ended",
  tooLong: "transactions.do.permit.refused.tooLong",
} as const satisfies Readonly<Record<string, MessageKey>>;

type GrantWord = keyof typeof GRANT_WORDS;

/**
 * What the page knows of the identity and the chain for a grant: its keys
 * and wallets, the currency fees are paid in, and the time.
 */
export interface GrantReads {
  readonly keys: IdentityKeysRead;
  /** The identity's wallets, lowercase. */
  readonly wallets: readonly string[];
  readonly currencyAsset: Hex;
  readonly nowMs: number;
}

/** A budget list's problem against the rule set's budget rules, if any. */
function budgetsWord(
  body: CapabilityGrantBody,
  currency: string
): GrantWord | null {
  const seen = new Set<string>();
  for (const b of body.budgets) {
    const asset = b.assetId.toLowerCase();
    const pair = `${b.kind}:${asset}`;
    const assetOk =
      b.kind === BUDGET.FEE ? asset === currency : asset === ZERO_WORD;
    const kindOk = b.kind === BUDGET.REP || b.kind === BUDGET.NIC;
    if ((!kindOk && b.kind !== BUDGET.FEE) || !assetOk || b.limit <= 0n) {
      return "limits";
    }
    if (seen.has(pair)) {
      return "limits";
    }
    seen.add(pair);
  }
  const fees = body.budgets.filter((b) => b.kind === BUDGET.FEE).length;
  if (fees !== 1) {
    return "feeLimit";
  }
  const rates = body.ops.some((op) => RATES.has(op));
  const ratingLimit = body.budgets.some(
    (b) => b.kind === BUDGET.REP || b.kind === BUDGET.NIC
  );
  return rates && !ratingLimit ? "ratingLimit" : null;
}

/**
 * CAPABILITY_GRANT as the chain would judge it, by what the page can see:
 * - the do screen's words, for what every rule set refuses before the
 *   block (`ops.rs` step 6): a grant to another identity, a kind of
 *   transaction no grant may list or that sends money (no rule set takes
 *   the payment limit it needs), its limits (exactly one fee limit, in
 *   the fee currency; a REP or NIC limit when it rates), and an end that
 *   isn't after its start and now, or is more than a year after its start;
 * - the record's words, for what the block refuses (`grant.rs`): a key
 *   already acting for the identity (KEY_ALREADY_ENROLLED), one of its own
 *   wallets (ADDRESS_BOUND), and a full set of keys (SESSION_KEY_LIMIT).
 *   Each key holds one grant, so the 256 grants limit comes after the 64
 *   keys.
 */
export function capabilityGrantGuard(
  body: CapabilityGrantBody,
  reads: GrantReads
): Say | null {
  const fault = grantWord(body, reads);
  if (fault !== null) {
    return { tone: "bad", key: GRANT_WORDS[fault] };
  }
  const problem = grantStateProblem(body, reads);
  return problem === null ? null : refused("CAPABILITY_GRANT", problem);
}

function grantWord(
  body: CapabilityGrantBody,
  reads: GrantReads
): GrantWord | null {
  if (body.granteeKind !== GRANTEE_KEY) {
    return "identity";
  }
  if (body.ops.some((op) => WALLET_ONLY.has(op))) {
    return "walletOnly";
  }
  if (body.ops.includes(OpType.BALANCE_TRANSFER)) {
    return "payments";
  }
  const budgets = budgetsWord(body, reads.currencyAsset.toLowerCase());
  if (budgets !== null) {
    return budgets;
  }
  // A grant starts at its notBefore or, when that is 0, at the
  // transaction's own start, which the page takes as now.
  const now = BigInt(reads.nowMs);
  const start = body.notBefore === 0n ? now : body.notBefore;
  if (body.expiresAt <= (start > now ? start : now)) {
    return "ended";
  }
  return body.expiresAt - start > BigInt(MAX_GRANT_MS) ? "tooLong" : null;
}

/** The block's refusals the page can see, by the chain's names. */
export function grantStateProblem(
  body: CapabilityGrantBody,
  reads: GrantReads
): string | null {
  const grantee = body.grantee.toLowerCase();
  const active = reads.keys.keys.filter((key) => key.status === "active");
  if (active.some((key) => key.keyId === grantee)) {
    return "KEY_ALREADY_ENROLLED";
  }
  // A wallet's word is its address after 12 zero bytes (`word_address`).
  const wallet = /^0x0{24}/.test(grantee) ? `0x${grantee.slice(26)}` : null;
  if (
    body.granteeKeyType === KEY_TYPE_WALLET &&
    wallet !== null &&
    reads.wallets.some((w) => w.toLowerCase() === wallet)
  ) {
    return "ADDRESS_BOUND";
  }
  return active.length >= MAX_SESSION_KEYS ? "SESSION_KEY_LIMIT" : null;
}

/**
 * CAPABILITY_ACCEPT: no rule set runs it yet, so GET /v1/ops doesn't list
 * it and every grant is active from the start (`accept_modes` NONE). The
 * page says so plainly while the list leaves it out.
 */
export function capabilityAcceptGuard(
  _body: CapabilityAcceptBody,
  reads: { readonly listedOps: readonly string[] }
): Say | null {
  return reads.listedOps.includes("CAPABILITY_ACCEPT")
    ? null
    : { tone: "bad", key: "transactions.do.permitAccept.notYet" };
}
