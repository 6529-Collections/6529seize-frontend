import { WaitForTransactionReceiptTimeoutError, type Address, type Hex, type TransactionReceipt } from "viem";

/** Where a sent transaction stands while its receipt is awaited. */
export type WaitPhase = "pending" | "slow" | "underpriced";

/** What the wait needs to know of a sent transaction: its nonce and the most it offers per gas. */
export interface SentTransaction {
  readonly nonce: number;
  /** `maxFeePerGas`, or `gasPrice` for a legacy transaction; null when neither is known. */
  readonly feeCap: bigint | null;
}

/** The reads the wait makes; the page's read client has all of them. */
export interface WaitClient {
  waitForTransactionReceipt(args: {
    readonly hash: Hex;
    readonly timeout: number;
    readonly onReplaced: (replacement: {
      readonly reason: "cancelled" | "replaced" | "repriced";
      readonly transaction: { readonly hash: Hex };
    }) => void;
  }): Promise<TransactionReceipt>;
  getTransactionReceipt(args: { readonly hash: Hex }): Promise<TransactionReceipt>;
  getTransaction(args: { readonly hash: Hex }): Promise<{
    readonly nonce: number;
    readonly maxFeePerGas?: bigint | null | undefined;
    readonly gasPrice?: bigint | null | undefined;
  }>;
  getTransactionCount(args: { readonly address: Address; readonly blockTag: "latest" }): Promise<number>;
  getBlock(args: { readonly blockTag: "latest" }): Promise<{ readonly baseFeePerGas?: bigint | null | undefined }>;
}

/**
 * The wait ended because the transaction can no longer be included: another
 * transaction used its nonce (a cancel, or any other send from the wallet).
 */
export class TransactionGoneError extends Error {
  constructor(readonly hash: Hex) {
    super("the transaction was replaced or dropped");
    this.name = "TransactionGoneError";
  }
}

/** Each look at the chain lasts this long before the wait asks why it is still pending. */
const WAIT_WINDOW_MS = 30_000;
/** After this long without a block, the page says the transaction is late and why that usually is. */
export const SLOW_AFTER_MS = 90_000;
/** After a failed read, the next one waits this long. */
const READ_RETRY_MS = 3_000;
/** A node can answer a nonce read before it has the receipt: the receipt is asked for this many more times. */
const RECEIPT_RECHECKS = 4;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The nonce and fee cap of a sent transaction, from the read node or else from the wallet that sent it. */
async function sentTransactionOf(
  client: WaitClient,
  hash: Hex,
  fromWallet: ((hash: Hex) => Promise<SentTransaction | null>) | undefined
): Promise<SentTransaction | null> {
  const seen = await client.getTransaction({ hash }).catch(() => null);
  if (seen) return { nonce: seen.nonce, feeCap: seen.maxFeePerGas ?? seen.gasPrice ?? null };
  // A transaction whose fee is too low may never reach the site's node; the wallet still knows it.
  return (await fromWallet?.(hash).catch(() => null)) ?? null;
}

/** The receipt, asked for a few times: a nonce read can be ahead of the receipt read on a load-balanced RPC. */
async function receiptAfterNonce(client: WaitClient, hash: Hex, pauseMs: number): Promise<TransactionReceipt | null> {
  for (let attempt = 0; attempt < RECEIPT_RECHECKS; attempt++) {
    const receipt = await client.getTransactionReceipt({ hash }).catch(() => null);
    if (receipt) return receipt;
    await sleep(pauseMs);
  }
  return null;
}

type Look = { readonly receipt: TransactionReceipt; readonly hash: Hex } | "timeout" | "unreadable";

/** One look at the chain: the receipt, or why there is none yet. */
async function lookOnce(client: WaitClient, hash: Hex, timeout: number): Promise<Look> {
  let replacement: { reason: string; hash: Hex } | null = null;
  let receipt: TransactionReceipt;
  try {
    receipt = await client.waitForTransactionReceipt({
      hash,
      timeout,
      onReplaced: (found) => {
        replacement = { reason: found.reason, hash: found.transaction.hash };
      },
    });
  } catch (error) {
    // A failed read (a rate limit, a dropped connection) says nothing about the transaction.
    return error instanceof WaitForTransactionReceiptTimeoutError ? "timeout" : "unreadable";
  }
  const found = replacement as { reason: string; hash: Hex } | null;
  if (!found) return { receipt, hash };
  // The same call at a higher fee is this call; anything else in its place is not.
  if (found.reason === "repriced") return { receipt, hash: found.hash };
  throw new TransactionGoneError(hash);
}

function phaseOf(sent: SentTransaction | null, baseFee: bigint | null, waitedMs: number): WaitPhase {
  const feeCap = sent?.feeCap ?? null;
  if (feeCap !== null && baseFee !== null && feeCap < baseFee) return "underpriced";
  return waitedMs >= SLOW_AFTER_MS ? "slow" : "pending";
}

/**
 * Waits for a sent transaction, and ends when it can no longer be included.
 *
 * - It was included: resolves with its receipt.
 * - The wallet sent the same call again at a higher fee (a speed-up): resolves
 *   with that transaction's receipt and hash.
 * - Another transaction used its nonce (a cancel, or any other send): throws
 *   TransactionGoneError. A receipt of some other transaction is never taken
 *   for this one's.
 * - Still pending: reports why through `onPhase` and keeps waiting. Once the
 *   fee it offers is below the network's base fee it says so ("underpriced");
 *   otherwise, after a while, that it is late ("slow").
 *
 * The site's node may never have seen the transaction (a fee too low to be
 * passed on), so viem's own replacement check, which needs it, is not enough:
 * the wait also compares the sender's confirmed nonce with the transaction's,
 * read from the node or from the wallet.
 */
export async function waitForOutcome(args: {
  readonly client: WaitClient;
  readonly hash: Hex;
  readonly account: Address;
  readonly onPhase: (phase: WaitPhase) => void;
  /** Asks the sending wallet for the transaction, when the read node does not have it. */
  readonly fromWallet?: ((hash: Hex) => Promise<SentTransaction | null>) | undefined;
  readonly windowMs?: number | undefined;
  readonly pauseMs?: number | undefined;
  readonly now?: (() => number) | undefined;
}): Promise<{ readonly receipt: TransactionReceipt; readonly hash: Hex }> {
  const { client, hash, account } = args;
  const now = args.now ?? Date.now;
  const pauseMs = args.pauseMs ?? READ_RETRY_MS;
  const started = now();
  let sent: SentTransaction | null = null;
  for (;;) {
    const look = await lookOnce(client, hash, args.windowMs ?? WAIT_WINDOW_MS);
    if (look === "unreadable") {
      await sleep(pauseMs);
      continue;
    }
    if (look !== "timeout") return look;
    sent ??= await sentTransactionOf(client, hash, args.fromWallet);
    const [confirmed, block] = await Promise.all([
      client.getTransactionCount({ address: account, blockTag: "latest" }).catch(() => null),
      client.getBlock({ blockTag: "latest" }).catch(() => null),
    ]);
    if (sent && confirmed !== null && confirmed > sent.nonce) {
      // Its nonce is used. Either this is the receipt arriving, or another transaction took its place.
      const receipt = await receiptAfterNonce(client, hash, pauseMs);
      if (receipt) return { receipt, hash };
      throw new TransactionGoneError(hash);
    }
    args.onPhase(phaseOf(sent, block?.baseFeePerGas ?? null, now() - started));
  }
}

/**
 * The fees to ask the wallet for: room for the base fee to double before the
 * transaction stops being includable, plus the tip the network suggests. A
 * wallet may replace these with its own.
 */
export function feeHeadroom(args: {
  readonly baseFee: bigint | null | undefined;
  readonly gasPrice: bigint | null | undefined;
}): { readonly maxFeePerGas: bigint; readonly maxPriorityFeePerGas: bigint } | null {
  const { baseFee, gasPrice } = args;
  if (baseFee === null || baseFee === undefined || baseFee <= 0n) return null;
  // eth_gasPrice is the base fee plus the suggested tip.
  const tip = typeof gasPrice === "bigint" && gasPrice > baseFee ? gasPrice - baseFee : 1n;
  return { maxFeePerGas: 2n * baseFee + tip, maxPriorityFeePerGas: tip };
}
