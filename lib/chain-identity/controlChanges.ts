import type { Hex } from "viem";
import { objectId } from "@/lib/chain/codec/ids";
import type {
  ChainControlChange,
  ChainDraft,
  ChainIdentityControl,
} from "./gateway";
import { CANCEL_CONTROL, controlCancel, WORD } from "./identityOps";
import { ChainOperationError, draftOperation, verifyDraft } from "./operation";

/**
 * The identity control rule (rule version 11, chain-exec `control`) as the
 * Wallets section reads it: for an identity with no policy in force, a
 * wallet join, or a removal of another wallet, applies at once when more
 * than half of the identity's senior wallets sign it. With fewer it waits
 * memberChangeDelayMs as a pending change, and any one senior wallet can
 * cancel it with POLICY_CANCEL kind 4. A wallet that isn't senior can't
 * start one (0x2116 NOT_SENIOR), and a wallet may have at most 2 pending
 * changes, an identity 32 (0x2117 CHANGE_LIMIT).
 */

/** The most pending changes one wallet starts for its identity. */
export const MAX_WAITING_PER_WALLET = 2;
/** The most pending changes of one identity. */
export const MAX_WAITING_PER_IDENTITY = 32;

export const DAY_MS = 86_400_000;
const OP_IDENTITY_JOIN = 0x010f;
const OP_POLICY_CANCEL = 0x010b;

const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * When a change due at `dueMs` applies: its queue item runs once the UTC
 * day of its due time has ended, so in the first block from 00:00 UTC the
 * next day.
 */
export const appliesFromMs = (dueMs: number): number =>
  (Math.floor(dueMs / DAY_MS) + 1) * DAY_MS;

/** How long before a change applies its cancel stops being offered. */
const CANCEL_LEAD_MS = 60_000;

/**
 * Where the cancel of a change due at `dueMs` ends: one minute before it
 * applies. A block from 00:00 UTC runs the change's queue item before its
 * transactions (chain-state `queue::next_due`), and would refuse a later
 * cancel with 0x1002 NOT_FOUND, fee charged; a cancel whose window ends
 * here is refused EXPIRED by any such block instead, which no block can
 * carry, so nothing is charged (chain-tx `check_window`).
 */
export const cancelEndsMs = (dueMs: number): number =>
  appliesFromMs(dueMs) - CANCEL_LEAD_MS;

/**
 * How long a cancel's draft is valid at most. The node refuses a draft
 * whose window is longer than a transaction may be valid (the rule set's
 * maxValidityMs, a day), counted from its default notBefore a minute
 * before now; an hour is well inside it.
 */
const CANCEL_VALID_MS = 60 * 60_000;

/**
 * The expiresAt a cancel that ends at `endMs` is drafted with at `nowMs`:
 * an hour on, and never after its end (`cancelEndsMs`).
 */
export const cancelExpiresMs = (endMs: number, nowMs: number): number =>
  Math.min(endMs, nowMs + CANCEL_VALID_MS);

/**
 * The id of the pending change a join's transaction makes,
 * `ObjectId(txId, 0, IDENTITY_JOIN)`; null for a txId that isn't a word.
 */
export const joinChangeId = (txId: string): Hex | null =>
  WORD.test(txId)
    ? (objectId(txId as Hex, 0, OP_IDENTITY_JOIN).toLowerCase() as Hex)
    : null;

/** A change of the identity, found by its id. */
export const findChange = <T extends ChainControlChange>(
  changes: readonly T[],
  changeId: Hex | null
): T | null => changes.find((item) => same(item.changeId, changeId)) ?? null;

/** Whether `wallet` is one of the identity's senior wallets. */
export const isSenior = (control: ChainIdentityControl, wallet: Hex): boolean =>
  control.wallets.some(
    (item) => same(item.wallet, wallet) && item.standing === "senior"
  );

/**
 * What a join `wallet` signs alone does, read at `nowMs`:
 * - "open": the control rule doesn't decide for this identity;
 * - "atOnce": this wallet alone is more than half of the senior wallets;
 * - "waits": it waits `delayMs` once it goes through, and applies from
 *   `appliesFromMs` at the earliest;
 * - "tooNew": this wallet isn't senior, so the chain refuses it;
 * - "walletLimit" or "identityLimit": too many changes already wait.
 */
export type JoinStart =
  | { readonly kind: "open" }
  | { readonly kind: "atOnce" }
  | {
      readonly kind: "waits";
      readonly seniors: number;
      readonly delayMs: number;
      readonly appliesFromMs: number;
    }
  | { readonly kind: "tooNew" }
  | { readonly kind: "walletLimit" }
  | { readonly kind: "identityLimit" };

export function joinStart(
  control: ChainIdentityControl | null,
  wallet: Hex,
  nowMs: number
): JoinStart {
  if (!control?.decides) {
    return { kind: "open" };
  }
  // Every signer must be senior (NOT_SENIOR), before any count.
  if (!isSenior(control, wallet)) {
    return { kind: "tooNew" };
  }
  if (control.atOnceSigners !== null && control.atOnceSigners <= 1) {
    return { kind: "atOnce" };
  }
  // A change that waits counts against the limits (CHANGE_LIMIT); the
  // lapsed ones go before the count.
  const mine = control.pending.filter((item) =>
    same(item.proposer, wallet)
  ).length;
  if (mine >= MAX_WAITING_PER_WALLET) {
    return { kind: "walletLimit" };
  }
  if (control.pending.length >= MAX_WAITING_PER_IDENTITY) {
    return { kind: "identityLimit" };
  }
  return {
    kind: "waits",
    seniors: control.seniors,
    delayMs: control.memberChangeDelayMs,
    appliesFromMs: appliesFromMs(nowMs + control.memberChangeDelayMs),
  };
}

/** chain-exec `control::lapse`'s reasons, by code. */
const LAPSE_REASONS = {
  1: "identity",
  2: "policy",
  3: "proposer",
  4: "walletBound",
  5: "rejoinWait",
  6: "identityFull",
  7: "walletGone",
  8: "lastWallet",
  9: "memberGone",
  10: "walletRule",
} as const satisfies Readonly<Record<number, string>>;

export type LapseReason = (typeof LAPSE_REASONS)[keyof typeof LAPSE_REASONS];

/** A lapsed change's reason, by its code; null for a code not known here. */
export const lapseReason = (code: number): LapseReason | null =>
  (LAPSE_REASONS as Readonly<Record<number, LapseReason>>)[code] ?? null;

/** The kinds of change the control read lists, and "other" for any more. */
export type ControlKind = "join" | "remove" | "firstPolicy" | "other";

export const controlKind = (change: ChainControlChange): ControlKind =>
  change.kind === "join" ||
  change.kind === "remove" ||
  change.kind === "firstPolicy"
    ? change.kind
    : "other";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The expiry a draft's signed header gives, in ms: decimal digits only, or
 * a number, either way a safe integer above 0. Null for anything else,
 * which is refused before anything is signed.
 */
function signedExpiry(value: unknown): number | null {
  let ms = Number.NaN;
  if (typeof value === "number") {
    ms = value;
  } else if (typeof value === "string" && /^[0-9]+$/.test(value)) {
    ms = Number(value);
  }
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}

const notTheCancel = () =>
  new ChainOperationError(
    "draft_mismatch",
    "This isn't the cancel of that waiting change. Nothing was signed."
  );

/** UTF-16 code unit order, the order sort() gives with no compare function. */
const byCodeUnit = (a: string, b: string): number => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

/**
 * Throws unless `draft` is exactly POLICY_CANCEL kind 4 of `changeId` for
 * `principal`, signed by `signer` alone: the operation, its two body
 * fields and nothing else, the principal and key, a txId equal to the
 * digest of what will be signed, and a signed expiresAt above 0 and no
 * later than `expiresAtMs` (`signedExpiry`), itself a finite time.
 */
export function assertControlCancel(
  draft: ChainDraft,
  principal: Hex,
  signer: Hex,
  changeId: Hex,
  expiresAtMs: number
): void {
  const { request, primaryType } = controlCancel(principal, signer, changeId);
  verifyDraft(draft, request, primaryType);
  const body = draft.typedData.message["body"];
  const header = draft.typedData.message["header"];
  const expiresAt = isRecord(header) ? signedExpiry(header["expiresAt"]) : null;
  const fields = isRecord(body) ? Object.keys(body).sort(byCodeUnit) : [];
  const [only, ...others] = draft.signatures;
  if (
    !Number.isFinite(expiresAtMs) ||
    expiresAt === null ||
    expiresAt > expiresAtMs ||
    Number(draft.opType) !== OP_POLICY_CANCEL ||
    !isRecord(body) ||
    fields.join(",") !== "kind,proposalId" ||
    Number(body["kind"]) !== CANCEL_CONTROL ||
    !same(String(body["proposalId"]), changeId) ||
    others.length > 0 ||
    only?.role !== 0 ||
    !same(only.signer, signer)
  ) {
    throw notTheCancel();
  }
}

/**
 * Drafts and checks, at `nowMs`, the cancel of waiting change `changeId`
 * that ends at `endMs` (`cancelEndsMs`): it expires within the hour, and
 * never after its end (`cancelExpiresMs`).
 */
export async function draftControlCancel(
  principal: Hex,
  signer: Hex,
  changeId: Hex,
  { endMs, nowMs }: { readonly endMs: number; readonly nowMs: number },
  signal?: AbortSignal
): Promise<ChainDraft> {
  const { request, primaryType } = controlCancel(principal, signer, changeId);
  const draft = await draftOperation(
    { ...request, expiresAt: cancelExpiresMs(endMs, nowMs) },
    primaryType,
    signal
  );
  assertControlCancel(draft, principal, signer, changeId, endMs);
  return draft;
}
