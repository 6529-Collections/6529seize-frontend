/**
 * A shared wallet and its proposals, as the 6529 chain's gateway serves
 * them (chain-api `policy.rs` `shared_account` and `policy_json`, and
 * `proposals.rs` `of_account`, `summary`, `summary_v2` and
 * `proposal_v2`), read at the head. Each reader returns null when any part
 * it needs doesn't read, so nothing is judged from a read in part. Figures
 * past 2^53 come as decimal strings; times are ms.
 */
import { chainGatewayGet } from "@/lib/chain-identity/gateway";

import { wordAddress } from "./policyCheck";
import type { RuleMember, RuleNode } from "./policyRules";

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const WORD = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** Whole bytes of hex: 0x and an even count of hex digits. */
const isHexBytes = (value: string): boolean =>
  /^0x[0-9a-fA-F]*$/.test(value) && value.length % 2 === 0;

const byte = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 255;

const count = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

const word = (value: unknown): string | null =>
  typeof value === "string" && WORD.test(value) ? value.toLowerCase() : null;

const address = (value: unknown): string | null =>
  typeof value === "string" && ADDRESS.test(value) ? value.toLowerCase() : null;

/** A decimal string, as a bigint; null for anything else. */
const big = (value: unknown): bigint | null =>
  typeof value === "string" && /^\d+$/.test(value) ? BigInt(value) : null;

/** A time in ms as a decimal string, within 2^53; null for anything else. */
function msOf(value: unknown): number | null {
  const n = big(value);
  return n !== null && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null;
}

/** A list read item by item; null if any item doesn't read. */
function listOf<T>(value: unknown, item: (v: unknown, i: number) => T | null) {
  if (!Array.isArray(value)) {
    return null;
  }
  const out: T[] = [];
  for (const [i, v] of value.entries()) {
    const read = item(v, i);
    if (read === null) {
      return null;
    }
    out.push(read);
  }
  return out;
}

// ------------------------------------------------------------ the account

/** A shared wallet's rules, Policy version 1. */
export interface SharedPolicyRead {
  readonly version: number;
  readonly members: readonly RuleMember[];
  readonly nodes: readonly RuleNode[];
  /**
   * Whether a payment waits for the members' approvals of a proposal: its
   * rule counts time or weight. Otherwise the members sign the payment
   * itself together.
   */
  readonly paymentsByProposal: boolean;
}

function memberOf(value: unknown, index: number): RuleMember | null {
  const id = isRecord(value) ? word(value["id"]) : null;
  if (!isRecord(value) || !byte(value["kind"]) || id === null) {
    return null;
  }
  return { index, kind: value["kind"], address: wordAddress(id) };
}

function nodeOf(value: unknown): RuleNode | null {
  if (!isRecord(value) || !byte(value["class"]) || !byte(value["op"])) {
    return null;
  }
  const inputs = listOf(value["inputs"], (v) => (byte(v) ? v : null));
  const arg = value["arg"];
  if (inputs === null || typeof arg !== "string" || !isHexBytes(arg)) {
    return null;
  }
  return {
    class: value["class"],
    op: value["op"],
    inputs,
    arg: arg.toLowerCase(),
  };
}

/** `policy_json` of a shared wallet's rules, read from its flat `body`. */
function sharedPolicyOf(value: unknown): SharedPolicyRead | null {
  const body = isRecord(value) ? value["body"] : null;
  const rules = isRecord(value) ? value["rules"] : null;
  if (!isRecord(body) || !byte(body["version"]) || !Array.isArray(rules)) {
    return null;
  }
  const members = listOf(body["members"], memberOf);
  const nodes = listOf(body["nodes"], nodeOf);
  const money = rules.find(
    (rule) => isRecord(rule) && rule["class"] === "money"
  ) as Json | undefined;
  if (
    members === null ||
    nodes === null ||
    money === undefined ||
    typeof money["direct"] !== "boolean"
  ) {
    return null;
  }
  return {
    version: body["version"],
    members,
    nodes,
    paymentsByProposal: !money["direct"],
  };
}

export interface SharedAccountRead {
  /** The shared wallet's id, a 32-byte word, lowercase. */
  readonly account: string;
  /** "active", or a state in which it signs nothing. */
  readonly status: string;
  /** Its rules in force at `nowMs`; null for none. */
  readonly policy: SharedPolicyRead | null;
  /** A change, or a recovery, that waits until `appliesAtMs`. */
  readonly pending: {
    readonly kind: "recovery" | "weakening";
    readonly appliesAtMs: number;
    readonly policy: SharedPolicyRead;
  } | null;
  readonly nowMs: number;
  /** Its $fake6529, in base units. */
  readonly balance: bigint;
  /** The nonce its next transaction takes, on nonce lane 0. */
  readonly nextNonce: bigint;
}

/** The answer of GET /v1/shared/{account}; null if any part doesn't read. */
export function sharedAccountOf(data: unknown): SharedAccountRead | null {
  if (!isRecord(data)) {
    return null;
  }
  const account = word(data["account"]);
  const policy =
    data["policy"] === null ? null : sharedPolicyOf(data["policy"]);
  const nowMs = msOf(data["nowMs"]);
  const balance = isRecord(data["balance"])
    ? big(data["balance"]["available"])
    : null;
  const nextNonce = big(data["nextNonce"]);
  const raw = data["pending"] ?? null;
  let pending: SharedAccountRead["pending"] | undefined = null;
  if (raw !== null) {
    const kind = isRecord(raw) ? raw["kind"] : null;
    const appliesAtMs = isRecord(raw) ? msOf(raw["appliesAtMs"]) : null;
    const next = isRecord(raw) ? sharedPolicyOf(raw["policy"]) : null;
    pending =
      (kind === "recovery" || kind === "weakening") &&
      appliesAtMs !== null &&
      next !== null
        ? { kind, appliesAtMs, policy: next }
        : undefined;
  }
  if (
    account === null ||
    typeof data["status"] !== "string" ||
    (data["policy"] !== null && policy === null) ||
    pending === undefined ||
    nowMs === null ||
    balance === null ||
    nextNonce === null
  ) {
    return null;
  }
  return {
    account,
    status: data["status"],
    policy,
    pending,
    nowMs,
    balance,
    nextNonce,
  };
}

// ------------------------------------------------------------ proposals

/** What a proposal does, as the chain names its action's pair. */
export type ProposalKind =
  | "payment"
  | "changeRules"
  | "recovery"
  | "stopChange"
  | "other";

const KINDS: readonly ProposalKind[] = [
  "payment",
  "changeRules",
  "recovery",
  "stopChange",
  "other",
];

/**
 * Why a proposal takes no more answers: "carriedOut", "cancelled",
 * "ended", "expired"; "oldForm", made before rule version 15's forms;
 * "actionNotRun", its action no longer one the chain carries out;
 * "rulesChanged", the shared wallet's rules changed since it was made.
 */
export type ProposalClosed =
  | "carriedOut"
  | "cancelled"
  | "ended"
  | "expired"
  | "oldForm"
  | "actionNotRun"
  | "rulesChanged"
  | "other";

const CLOSED: readonly ProposalClosed[] = [
  "carriedOut",
  "cancelled",
  "ended",
  "expired",
  "oldForm",
  "actionNotRun",
  "rulesChanged",
];

/** The pair of a payment, the one action of a proposal made before them. */
const PAYMENT_PAIR = { opType: 0x0901, opVersion: 1, kind: "payment" } as const;

export interface ProposalRow {
  readonly proposalId: string;
  /** 2 for a proposal made in rule version 15's forms; 1 before. */
  readonly schemaVersion: 1 | 2;
  readonly account: string;
  /** Null while it takes answers; else why not. */
  readonly closed: ProposalClosed | null;
  readonly pair: {
    readonly opType: number;
    readonly opVersion: number;
    readonly kind: ProposalKind;
  };
  /** The member wallet that made a change of rules; null for others. */
  readonly creator: string | null;
  readonly createdMs: number;
  readonly expiresMs: number;
  /** When a payment's wait began; 0 for none. */
  readonly queuedMs: number;
  /** How many members approved. */
  readonly memberApprovals: number;
  /** The hash of its action; null before rule version 15's forms. */
  readonly actionHash: string | null;
  /**
   * A payment's asset, amount and recipient, as a pick shows them; null
   * for another action, or a payment whose action doesn't read, since
   * nothing is judged from it.
   */
  readonly payment: ProposalPayment | null;
}

export interface ProposalPayment {
  readonly assetId: string;
  readonly amount: bigint;
  /** A wallet's address, or an identity's or shared wallet's id; null for another kind. */
  readonly to: string | null;
}

function paymentOf(value: unknown): ProposalPayment | null {
  if (!isRecord(value) || !isRecord(value["to"])) {
    return null;
  }
  const assetId = word(value["assetId"]);
  const amount = big(value["amount"]);
  return assetId === null || amount === null
    ? null
    : { assetId, amount, to: recipientOf(value["to"]) };
}

/** A payment's recipient: a wallet's address, or an identity's or shared wallet's id. */
function recipientOf(to: Json): string | null {
  if (to["kind"] === "address") {
    return address(to["address"]);
  }
  return to["kind"] === "account" ? word(to["account"]) : null;
}

function pairOf(value: unknown): ProposalRow["pair"] | null {
  if (
    !isRecord(value) ||
    !count(value["opType"]) ||
    !count(value["opVersion"])
  ) {
    return null;
  }
  const kind = KINDS.find((k) => k === value["kind"]) ?? "other";
  return { opType: value["opType"], opVersion: value["opVersion"], kind };
}

/** One row of GET /v1/shared/{account}/proposals; null if it doesn't read. */
function proposalRowOf(value: unknown): ProposalRow | null {
  if (!isRecord(value)) {
    return null;
  }
  const two = value["schemaVersion"] === 2;
  const proposalId = word(value["proposalId"]);
  const account = word(value["account"]);
  const why = value["closedWhy"];
  const closed =
    value["takesApprovals"] === true
      ? null
      : (CLOSED.find((c) => c === why) ?? "other");
  const pair = two ? pairOf(value["pair"]) : PAYMENT_PAIR;
  const creator = isRecord(value["creator"])
    ? address(value["creator"]["address"])
    : null;
  const createdMs = msOf(value["createdMs"]);
  const expiresMs = msOf(value["expiresMs"]);
  const queuedMs = msOf(value["queuedMs"]);
  const actionHash = two ? word(value["actionHash"]) : null;
  if (
    proposalId === null ||
    account === null ||
    typeof value["takesApprovals"] !== "boolean" ||
    pair === null ||
    createdMs === null ||
    expiresMs === null ||
    queuedMs === null ||
    !count(value["memberApprovals"]) ||
    (two && actionHash === null)
  ) {
    return null;
  }
  return {
    proposalId,
    schemaVersion: two ? 2 : 1,
    account,
    closed,
    pair,
    creator,
    createdMs,
    expiresMs,
    queuedMs,
    memberApprovals: value["memberApprovals"],
    actionHash,
    payment: pair.kind === "payment" ? paymentOf(value["action"]) : null,
  };
}

/** The answer of GET /v1/shared/{account}/proposals; null if a row doesn't read. */
export const proposalListOf = (data: unknown): readonly ProposalRow[] | null =>
  listOf(data, proposalRowOf);

/** A member of the rules in force, and its answer to a proposal. */
export interface ProposalMember {
  readonly address: string;
  readonly approved: boolean;
  /** Whether its approval counts now: its own rules haven't changed since. */
  readonly counts: boolean;
  /** The keys its counting approval signed with, which no other member can use. */
  readonly keys: readonly string[];
  /** Whether it took its approval back. */
  readonly takenBack: boolean;
}

/**
 * What carrying it out would do now: "carriesOut"; "startsWait", a
 * payment whose rule waits, its wait starts; "notYet"; "closed".
 */
export type ProposalExecute = "carriesOut" | "startsWait" | "notYet" | "closed";

export interface ProposalRead extends ProposalRow {
  /** The members of the rules in force; empty once they changed. */
  readonly members: readonly ProposalMember[];
  /** Null for a proposal made before rule version 15's forms. */
  readonly execute: ProposalExecute | null;
  /** The action as the read gives it, for a member's answer to repeat. */
  readonly action: unknown;
}

function proposalMemberOf(value: unknown): ProposalMember | null {
  const at = isRecord(value) ? address(value["address"]) : null;
  const keys = isRecord(value) ? listOf(value["keys"], address) : null;
  if (
    !isRecord(value) ||
    at === null ||
    keys === null ||
    typeof value["approved"] !== "boolean" ||
    typeof value["counts"] !== "boolean" ||
    typeof value["takenBack"] !== "boolean"
  ) {
    return null;
  }
  return {
    address: at,
    approved: value["approved"],
    counts: value["counts"],
    keys,
    takenBack: value["takenBack"],
  };
}

const EXECUTE: readonly ProposalExecute[] = [
  "carriesOut",
  "startsWait",
  "notYet",
  "closed",
];

/**
 * The answer of GET /v1/proposal/{id} for a proposal in rule version 15's
 * forms; null for an earlier one, which a member answers no more, or for
 * an answer that doesn't read.
 */
export function proposalOf(
  data: unknown,
  proposalId: string
): ProposalRead | null {
  if (!isRecord(data) || data["schemaVersion"] !== 2) {
    return null;
  }
  const row = proposalRowOf({ ...data, proposalId });
  const members = listOf(data["members"], proposalMemberOf);
  const execute = EXECUTE.find((e) => e === data["execute"]) ?? null;
  if (row === null || members === null || execute === null) {
    return null;
  }
  return { ...row, members, execute, action: data["action"] ?? null };
}

/**
 * A shared wallet's proposals at the head, open ones first: null when no
 * shared wallet has that id; "unknown" when the read fails or a row
 * doesn't read.
 */
export async function readProposals(
  account: string,
  signal?: AbortSignal
): Promise<readonly ProposalRow[] | null | "unknown"> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/shared/${account.toLowerCase()}/proposals`,
      { signal, query: { at: "head" }, nullOn404: true }
    );
    return data === null ? null : (proposalListOf(data) ?? "unknown");
  } catch {
    return "unknown";
  }
}

/**
 * One proposal at the head: null when none has that id, or it was made
 * before rule version 15's forms; "unknown" when the read fails.
 */
export async function readProposal(
  proposalId: string,
  signal?: AbortSignal
): Promise<ProposalRead | null | "unknown"> {
  const id = proposalId.toLowerCase();
  try {
    const data = await chainGatewayGet<unknown>(`/v1/proposal/${id}`, {
      signal,
      query: { at: "head" },
      nullOn404: true,
    });
    if (data === null || (isRecord(data) && data["schemaVersion"] !== 2)) {
      return null;
    }
    return proposalOf(data, id) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * What a form asks of a wallet it names (GET /v1/policy/wallet/{address},
 * chain-api `wallet_facts`): whether it has signed on the 6529 chain, the
 * only kind of wallet a shared wallet's rules can add as a member, and
 * the identity it's in, by its id word.
 */
export interface WalletFacts {
  readonly wallet: string;
  readonly proven: boolean;
  readonly identity: string | null;
}

export function walletFactsOf(data: unknown): WalletFacts | null {
  if (!isRecord(data) || typeof data["proven"] !== "boolean") {
    return null;
  }
  const wallet = address(data["wallet"]);
  const identity = data["boundTo"] === null ? null : word(data["boundTo"]);
  if (wallet === null || (identity === null && data["boundTo"] !== null)) {
    return null;
  }
  return { wallet, proven: data["proven"], identity };
}

/**
 * The members' addresses of an identity's rules as GET /v1/policy/{id}
 * serves them (chain-api `policy_json`): null for no rules, or for none
 * waiting; undefined where it doesn't read.
 */
function memberAddressesOf(
  policy: unknown
): readonly string[] | null | undefined {
  if (policy === null) {
    return null;
  }
  const members = isRecord(policy) ? policy["members"] : undefined;
  if (!Array.isArray(members)) {
    return undefined;
  }
  const out: string[] = [];
  for (const member of members as readonly unknown[]) {
    const wallet = isRecord(member) ? address(member["address"]) : null;
    if (wallet === null) {
      return undefined;
    }
    out.push(wallet);
  }
  return out;
}

/**
 * Whether an identity's signing rules, in force or waiting, name a wallet
 * (GET /v1/policy/{identity}). A wallet they name can't take rules of its
 * own (chain-exec `wallet.rs`, `named_by_identity_policy`: 0x2212
 * POLICY_ON_MEMBER). False only for an identity whose rules read and
 * don't name it, or that has none. "unknown" when the read fails or
 * doesn't read: among them a record the node can't read as the
 * identity's rules (422), which the chain counts as naming the wallet,
 * and no identity with that id (404), though the wallet is bound to it.
 */
export async function readNamedByIdentity(
  identity: string,
  wallet: string,
  signal?: AbortSignal
): Promise<boolean | "unknown"> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/policy/${identity.toLowerCase()}`,
      { signal, query: { at: "head" } }
    );
    if (!isRecord(data)) {
      return "unknown";
    }
    const pending = data["pending"];
    const inForce = memberAddressesOf(data["policy"]);
    // A waiting change that doesn't read as one doesn't read at all.
    const waitingPolicy = isRecord(pending) ? pending["policy"] : undefined;
    const waiting = pending === null ? null : memberAddressesOf(waitingPolicy);
    if (inForce === undefined || waiting === undefined) {
      return "unknown";
    }
    const wanted = wallet.toLowerCase();
    return [...(inForce ?? []), ...(waiting ?? [])].includes(wanted);
  } catch {
    return "unknown";
  }
}

/** A wallet's facts at the head; "unknown" when the read fails. */
export async function readWalletFacts(
  wallet: string,
  signal?: AbortSignal
): Promise<WalletFacts | "unknown"> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/policy/wallet/${wallet.toLowerCase()}`,
      { signal, query: { at: "head" }, nullOn404: true }
    );
    const facts = walletFactsOf(data);
    return facts?.wallet === wallet.toLowerCase() ? facts : "unknown";
  } catch {
    return "unknown";
  }
}
