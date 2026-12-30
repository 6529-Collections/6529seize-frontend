import type { Address, Hex, PublicClient, TransactionReceipt } from "viem";

import { getStreamClient, STREAM_CHAIN } from "./clientSource";
import { hasCanonicalBlock } from "./receiptBlock";
import { callDigest } from "./streamTx";

type HistoricalStart = (client: PublicClient, receipt: TransactionReceipt) => Promise<boolean>;

export interface Attempt {
  readonly digest: Hex;
  readonly hash?: Hex | undefined;
  /** A terminal replacement holds the same nonce as the original request. */
  readonly replacedNonce?: number;
  /** A hint only. Until verified, the explorer link stays on the original. */
  readonly candidate?: { readonly hash: Hex; readonly nonce: number; readonly repriced: boolean };
}

// Carry a hint only from the sender that checked the replaced transaction.
// The hint cannot authorize a retry or establish success by itself.
const hints = new WeakMap<Error, NonNullable<Attempt["candidate"]>>();

export function keepReplacement(error: Error, candidate: NonNullable<Attempt["candidate"]>) {
  hints.set(error, candidate);
}

export function replacementFor(error: Error) {
  return hints.get(error);
}

export function isHash(value: unknown): value is Hex {
  return typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);
}

// The RPC relay can retain orphaned receipts. Require the live transaction,
// not a nonce change, before considering a failed attempt retryable.
export async function creationStatus(
  account: Address,
  attempt: Attempt,
  receipt?: TransactionReceipt,
  historicalStart?: HistoricalStart,
) {
  const { hash, digest } = attempt;
  if (!hash) return null;
  const client = getStreamClient();
  const [chain, tx, result] = await Promise.all([
    client.getChainId(),
    client.getTransaction({ hash }),
    receipt ?? client.getTransactionReceipt({ hash }),
  ]);
  if (
    chain !== STREAM_CHAIN.id || tx.chainId !== chain || tx.hash !== hash ||
    tx.from.toLowerCase() !== account.toLowerCase() || !tx.to ||
    callDigest(tx.to, tx.value, tx.input) !== digest ||
    result.transactionHash !== hash || !isHash(result.blockHash) ||
    tx.blockHash !== result.blockHash || typeof result.blockNumber !== "bigint" || tx.blockNumber !== result.blockNumber ||
    result.from.toLowerCase() !== account.toLowerCase() || result.to?.toLowerCase() !== tx.to.toLowerCase()
  ) return null;
  // Recheck every fresh result and every outcome that could permit another prompt.
  // A previously successful original always blocks a retry, even outside the relay window.
  if (attempt.replacedNonce !== undefined && tx.nonce !== attempt.replacedNonce) return null;
  const cancelled = attempt.replacedNonce !== undefined && result.status === "success" &&
    tx.input === "0x" && tx.value === 0n && tx.from.toLowerCase() === tx.to.toLowerCase();
  const needsBlock = historicalStart !== undefined || receipt !== undefined || result.status !== "success" || attempt.replacedNonce !== undefined;
  const older = historicalStart && result.status === "success" && !cancelled
    ? () => historicalStart(client, result)
    : undefined;
  if (needsBlock && !(await hasCanonicalBlock(client, result, older))) return null;
  if (cancelled) return { outcome: "cancelled", receipt: result };
  // A relay response can be incomplete even when the client type is narrow.
  const outcome: unknown = result.status;
  return outcome === "success" || outcome === "reverted" ? { outcome, receipt: result } : null;
}

export async function candidateProof(attempt: Attempt): Promise<Attempt | null> {
  const candidate = attempt.candidate;
  if (!candidate) return attempt;
  const { hash, nonce, repriced } = candidate;
  if (repriced) return { hash, digest: attempt.digest, replacedNonce: nonce };
  const tx = await getStreamClient().getTransaction({ hash });
  if (!tx.to) return null;
  return { hash, digest: callDigest(tx.to, tx.value, tx.input), replacedNonce: nonce };
}

/** Reconcile a speed-up or displacement first. If it lost its block, the
 * original transaction can still mine. Recheck that exact call at its height. */
export async function resolveAttempt(account: Address, attempt: Attempt, historicalStart?: HistoricalStart) {
  const proof = await candidateProof(attempt).catch(() => null);
  const result = proof && await creationStatus(account, proof, undefined, attempt.candidate?.repriced === false ? undefined : historicalStart).catch(() => null);
  if (!attempt.candidate) return result;
  if (result) {
    // A different successful call cannot confirm this intent.
    return result.outcome === "success" && !attempt.candidate.repriced ? null : result;
  }
  const original = { hash: attempt.hash, digest: attempt.digest, replacedNonce: attempt.candidate.nonce };
  return creationStatus(account, original, undefined, historicalStart).catch(() => null);
}
