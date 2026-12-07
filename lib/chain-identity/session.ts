import type { Hex } from "viem";
import { draftExpiresAt, isFinalStatus } from "./chainTx";
import { chainGateway, type ChainDraft } from "./gateway";
import {
  capabilityRevoke,
  createdGrantId,
  IDENTITY_SESSION_OPS,
  OP_POLL_BALLOT_SET,
  OP_VOTE_SET,
  sessionKeyGrant,
} from "./identityOps";
import {
  createSessionKeyPair,
  sessionKeyStore,
  type PendingSessionKey,
  type StoredSessionKey,
} from "./sessionKey";
import { readGrant } from "./state";

/**
 * "Enable chain actions on this browser": one CAPABILITY_GRANT, signed by
 * the identity's wallet, lets a key held only by this browser sign profile
 * changes and REP and NIC ratings, so each rating needs no wallet prompt.
 * Once the chain runs votes and poll ballots (rule version 7), the grant
 * lists them too. The key signs only fees within its cap (`sessionFeeCap`);
 * the wallet signs the rest.
 */

/** How long a browser's key lasts, in days. */
export const SESSION_LIFETIME_DAYS = 30;
const SESSION_LIFETIME_MS = SESSION_LIFETIME_DAYS * 24 * 60 * 60 * 1000;
/** The fee budget covers about this many of the grant's own worst-case fee. */
const FEE_BUDGET_OPERATIONS = 400n;
/** A key this close to its end is replaced rather than used. */
const RENEW_MARGIN_MS = 10 * 60 * 1000;

export interface SessionPlan {
  readonly feeBudget: bigint;
  readonly expiresAtMs: number;
  readonly currencyAsset: Hex;
  /** The operations the grant lists, ascending. */
  readonly ops: readonly number[];
  /** The new key; kept pending once a block holds its grant. */
  readonly pair: Awaited<ReturnType<typeof createSessionKeyPair>>;
}

/** Votes and poll ballots join the grant once the chain runs them. */
const SESSION_WAVE_OPS: readonly number[] = [OP_VOTE_SET, OP_POLL_BALLOT_SET];

/** The operations a new grant lists, given the ones the chain runs. */
export function sessionOpsFor(running: readonly number[]): readonly number[] {
  const ops = new Set(IDENTITY_SESSION_OPS);
  for (const op of SESSION_WAVE_OPS) {
    if (running.includes(op)) {
      ops.add(op);
    }
  }
  return [...ops].sort((a, b) => a - b);
}

/** Whether the key's grant lets it sign `opType`. */
export const sessionKeyCanSign = (
  record: StoredSessionKey,
  opType: number
): boolean => (record.ops ?? IDENTITY_SESSION_OPS).includes(opType);

/** Sizes the fee budget from the network's current fees. Signs nothing. */
export async function planSession(
  principalId: Hex,
  wallet: Hex,
  nowMs: number,
  signal?: AbortSignal
): Promise<SessionPlan> {
  const { currencyAsset, ops: running } = await chainGateway.getOps(signal);
  const ops = sessionOpsFor(running?.map((op) => op.opType) ?? []);
  const pair = await createSessionKeyPair();
  const expiresAtMs = nowMs + SESSION_LIFETIME_MS;
  const probe = sessionKeyGrant(principalId, wallet, {
    keyId: pair.keyId,
    publicKeyHex: pair.publicKeyHex,
    currencyAsset,
    feeBudget: 1n,
    expiresAtMs,
    ops,
  });
  const draft = await chainGateway.draft(probe.request, signal);
  const perOperation = BigInt(draft.fee.maxFee);
  return {
    feeBudget: (perOperation > 0n ? perOperation : 1n) * FEE_BUDGET_OPERATIONS,
    expiresAtMs,
    currencyAsset,
    ops,
    pair,
  };
}

/** The grant for the plan's key, as a `/v1/draft` request. */
export const sessionGrantOperation = (
  principalId: Hex,
  wallet: Hex,
  plan: SessionPlan
) =>
  sessionKeyGrant(principalId, wallet, {
    keyId: plan.pair.keyId,
    publicKeyHex: plan.pair.publicKeyHex,
    currencyAsset: plan.currencyAsset,
    feeBudget: plan.feeBudget,
    expiresAtMs: plan.expiresAtMs,
    ops: plan.ops,
  });

/** The stored key for the plan, enrolled by the grant `grantTxId`. */
const keyRecord = (
  principalId: Hex,
  plan: SessionPlan,
  grantTxId: Hex
): StoredSessionKey => ({
  principalId: principalId.toLowerCase() as Hex,
  keyId: plan.pair.keyId,
  publicKeyHex: plan.pair.publicKeyHex,
  keyPair: plan.pair.keyPair,
  grantId: createdGrantId(grantTxId),
  expiresAtMs: plan.expiresAtMs,
  ops: plan.ops,
});

/** Keeps the key in this browser as the identity's key. */
export async function keepSessionKey(
  principalId: Hex,
  plan: SessionPlan,
  grantTxId: Hex
): Promise<void> {
  await sessionKeyStore.write(keyRecord(principalId, plan, grantTxId));
}

/**
 * Keeps the key once a block holds its grant (`draft`), as pending: it
 * lives only in the page until then, and a page closed before the grant is
 * final would lose it with the grant paid for. A pending key signs nothing
 * (`usableSessionKey` reads only the identity's key), and the identity's
 * current key, if any, stays its key until the new grant is final.
 */
export async function keepPendingSessionKey(
  principalId: Hex,
  plan: SessionPlan,
  draft: ChainDraft
): Promise<void> {
  await sessionKeyStore.writePending({
    ...keyRecord(principalId, plan, draft.txId),
    grantTxId: draft.txId,
    // Without an expiry in the header, the key's own end bounds the wait.
    pendingUntilMs: draftExpiresAt(draft) ?? plan.expiresAtMs,
  });
}

const sameKey = (record: StoredSessionKey, keyId: Hex): boolean =>
  record.keyId.toLowerCase() === keyId.toLowerCase();

/** The pending key as the identity's key, once its grant is final. */
async function promote(record: PendingSessionKey): Promise<void> {
  const key: StoredSessionKey = {
    principalId: record.principalId,
    keyId: record.keyId,
    publicKeyHex: record.publicKeyHex,
    keyPair: record.keyPair,
    grantId: record.grantId,
    expiresAtMs: record.expiresAtMs,
    ops: record.ops,
  };
  await sessionKeyStore.write(key);
  await sessionKeyStore.removePending(record.principalId);
}

/** Makes the pending key `keyId` the identity's key: its grant is final. */
export async function promotePendingSessionKey(
  principalId: Hex,
  keyId: Hex
): Promise<void> {
  const pending = await sessionKeyStore.readPending(principalId);
  if (pending !== null && sameKey(pending, keyId)) {
    await promote(pending);
  }
}

/** Drops the pending key `keyId`: a final block refused its grant. */
export async function dropPendingSessionKey(
  principalId: Hex,
  keyId: Hex
): Promise<void> {
  const pending = await sessionKeyStore.readPending(principalId);
  if (pending !== null && sameKey(pending, keyId)) {
    await sessionKeyStore.removePending(principalId);
  }
}

/**
 * How long past its expiresAt a grant no node knows is still waited for:
 * a node's finalized time trails the clock.
 */
const PENDING_GRACE_MS = 60 * 60 * 1000;

/**
 * The identity's pending key after checking its grant on the 6529 Network
 * (when a page loads, and while it waits): made the identity's key when
 * the grant is final, dropped when a final block refused it or no node
 * knows it well past its time; else still pending. Null with none left. A
 * read that fails leaves it pending.
 */
export async function settlePendingSessionKey(
  principalId: Hex,
  nowMs: number = Date.now(),
  signal?: AbortSignal
): Promise<PendingSessionKey | null> {
  let pending: PendingSessionKey | null;
  try {
    pending = await sessionKeyStore.readPending(principalId);
  } catch {
    return null;
  }
  if (pending === null) {
    return null;
  }
  let tx: Awaited<ReturnType<typeof chainGateway.getTx>>;
  try {
    tx = await chainGateway.getTx(pending.grantTxId, signal);
  } catch {
    return pending;
  }
  if (tx !== null && isFinalStatus(tx)) {
    await promote(pending);
    return null;
  }
  const refused = tx?.status === "failed" && tx.final !== false;
  const lost = tx === null && nowMs > pending.pendingUntilMs + PENDING_GRACE_MS;
  if (lost) {
    // No node knows the transaction any more: the chain's grant says
    // whether the key is good. Unread, the key stays pending.
    const grant = await grantStateOf(pending, nowMs, signal);
    if (grant === "active") {
      await promote(pending);
      return null;
    }
    if (grant === "unread") {
      return pending;
    }
  }
  if (refused || lost) {
    await sessionKeyStore.removePending(principalId);
    return null;
  }
  return pending;
}

/** Whether the chain holds the pending key's grant, active. */
async function grantStateOf(
  pending: PendingSessionKey,
  nowMs: number,
  signal: AbortSignal | undefined
): Promise<"active" | "none" | "unread"> {
  try {
    const grant = await readGrant(pending.grantId, nowMs, signal);
    return grant?.active === true ? "active" : "none";
  } catch {
    return "unread";
  }
}

/** This browser's usable session key for the identity, or null. */
export async function usableSessionKey(
  principalId: Hex,
  nowMs: number = Date.now()
): Promise<StoredSessionKey | null> {
  try {
    const record = await sessionKeyStore.read(principalId);
    return record && record.expiresAtMs - RENEW_MARGIN_MS > nowMs
      ? record
      : null;
  } catch {
    return null;
  }
}

/**
 * The revoke for the key's grant when it is still active on the chain, or
 * null when there is nothing left to end there.
 */
export async function sessionRevokeOperation(
  principalId: Hex,
  wallet: Hex,
  record: StoredSessionKey,
  signal?: AbortSignal
) {
  const grant = await readGrant(record.grantId, Date.now(), signal);
  return grant?.active
    ? capabilityRevoke(principalId, wallet, record.grantId, grant.version)
    : null;
}

/** Forgets this browser's keys for the identity, a pending one too. */
export async function forgetSessionKey(principalId: Hex): Promise<void> {
  await sessionKeyStore.remove(principalId);
  await sessionKeyStore.removePending(principalId);
}
