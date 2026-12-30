import { WaitForTransactionReceiptTimeoutError, type Address, type Hex, type Transaction, type TransactionReceipt } from "viem";

import { ReplacementPending } from "@/lib/stream/replacementPending";

/** Where a sent transaction stands while its receipt is awaited. */
export type WaitPhase = "pending" | "slow" | "underpriced";

/** What the wait needs to know of a sent transaction: its nonce and the most it offers per gas. */
export interface SentTransaction {
  readonly nonce: number;
  /** `maxFeePerGas`, or `gasPrice` for a legacy transaction; null when neither is known. */
  readonly feeCap: bigint | null;
}

export interface Replacement {
  readonly reason: "cancelled" | "replaced" | "repriced";
  readonly transaction: { readonly hash: Hex };
  readonly replacedTransaction?: Pick<Transaction, "hash" | "from" | "to" | "input" | "value" | "nonce" | "chainId">;
}

/** The reads the wait makes; the page's read client has all of them. */
export interface WaitClient {
  waitForTransactionReceipt(args: {
    readonly hash: Hex;
    readonly timeout: number;
    readonly onReplaced: (replacement: Replacement) => void;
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
 * The wait ended because the page can no longer follow the transaction.
 *
 * `certain` is true when the node saw another transaction take its place (a
 * cancel, or a different call): this call did not go through. It is false
 * when only the account's transaction count says so, or when neither the node
 * nor the wallet reports the transaction any more. The wallet may then have
 * sent the same call again at a higher fee, and that copy may have gone
 * through, so nothing may be said about the call itself.
 */
export class TransactionGoneError extends Error {
  constructor(
    readonly hash: Hex,
    readonly certain: boolean,
    readonly replacement?: Replacement
  ) {
    super(certain ? "the transaction was replaced" : "the transaction can no longer be followed");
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
/**
 * While neither the node nor the wallet reports the transaction, its own
 * nonce is unknown. The account's count read before sending is then the
 * lowest it can be. Once the count has moved past that, an earlier pending
 * transaction of the wallet may be what moved it, so the wait looks this many
 * times before it stops.
 */
const UNSEEN_PASSED_LOOKS = 2;
/** After this many looks in which neither the node nor the wallet reported the transaction, the wait stops (five minutes). */
const UNSEEN_LOOKS = 10;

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
  if (!fromWallet) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), READ_RETRY_MS);
  });
  try {
    return await Promise.race([fromWallet(hash), deadline]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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

interface Mined {
  readonly receipt: TransactionReceipt;
  readonly hash: Hex;
  readonly reprice?: Replacement;
}

type Look = Mined | "timeout" | "unreadable";

/** One look at the chain: the receipt, or why there is none yet. */
async function lookOnce(client: WaitClient, hash: Hex, timeout: number, journal: boolean): Promise<Look> {
  const seen: { replacement?: Replacement } = {};
  let receipt: TransactionReceipt;
  try {
    receipt = await client.waitForTransactionReceipt({
      hash,
      timeout,
      onReplaced: (found) => {
        seen.replacement = found;
      },
    });
  } catch (error) {
    if (journal && error instanceof ReplacementPending && error.original.hash === hash) {
      throw new TransactionGoneError(hash, false, {
        reason: "replaced",
        transaction: { hash: error.candidate },
        replacedTransaction: error.original,
      });
    }
    if (journal && seen.replacement) throw new TransactionGoneError(hash, false, seen.replacement);
    // A failed read (a rate limit, a dropped connection) says nothing about the transaction.
    return error instanceof WaitForTransactionReceiptTimeoutError ? "timeout" : "unreadable";
  }
  const found = seen.replacement;
  if (!found) return { receipt, hash };
  // The same call at a higher fee is this call; anything else in its place is not.
  if (found.reason === "repriced") {
    const mined = { receipt, hash: found.transaction.hash };
    return found.replacedTransaction ? { ...mined, reprice: found } : mined;
  }
  throw new TransactionGoneError(hash, true, found);
}

/** The looks in which neither the node nor the wallet reported the transaction. */
interface Unseen {
  looks: number;
  /** Of those, the looks in which the account's count had passed the count read before sending. */
  passed: number;
}

/** Counts one more such look, and says whether the wait should stop following the transaction. */
function lostTrack(unseen: Unseen, nonceBefore: number | null, confirmed: number | null): boolean {
  unseen.looks += 1;
  if (nonceBefore !== null && confirmed !== null && confirmed > nonceBefore) unseen.passed += 1;
  return unseen.passed >= UNSEEN_PASSED_LOOKS || unseen.looks >= UNSEEN_LOOKS;
}

function phaseOf(sent: SentTransaction | null, baseFee: bigint | null, waitedMs: number): WaitPhase {
  const feeCap = sent?.feeCap ?? null;
  if (feeCap !== null && baseFee !== null && feeCap < baseFee) return "underpriced";
  return waitedMs >= SLOW_AFTER_MS ? "slow" : "pending";
}

function trackingEnded(
  sent: SentTransaction | null,
  confirmed: number | null,
  unseen: Unseen,
  nonceBefore: number | null,
): boolean {
  if (sent) return confirmed !== null && confirmed > sent.nonce;
  return lostTrack(unseen, nonceBefore, confirmed);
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
 *
 * When neither reports the transaction, the wait still ends: once the
 * account's count has passed `nonceBefore` (the count read before sending),
 * or after five minutes of such looks. It then throws TransactionGoneError
 * with `certain` false, as it does whenever only a nonce shows the
 * transaction is gone: the same call may have gone through under another
 * hash, and the caller must read the chain before it says anything else.
 */
export async function waitForOutcome(args: {
  readonly client: WaitClient;
  readonly hash: Hex;
  readonly account: Address;
  readonly onPhase: (phase: WaitPhase) => void;
  /** Asks the sending wallet for the transaction, when the read node does not have it. */
  readonly fromWallet?: ((hash: Hex) => Promise<SentTransaction | null>) | undefined;
  /** The account's confirmed transaction count read before sending: the lowest nonce the transaction can have. */
  readonly nonceBefore?: number | null | undefined;
  /** A creation journal can resume a pending read without another send. */
  readonly stopAfterMs?: number | undefined;
  readonly windowMs?: number | undefined;
  readonly pauseMs?: number | undefined;
  readonly now?: (() => number) | undefined;
}): Promise<Mined> {
  const { client, hash, account } = args;
  const now = args.now ?? Date.now;
  const pauseMs = args.pauseMs ?? READ_RETRY_MS;
  const started = now();
  let sent: SentTransaction | null = null;
  const unseen: Unseen = { looks: 0, passed: 0 };
  for (;;) {
    if (args.stopAfterMs !== undefined && now() - started >= args.stopAfterMs) throw new TransactionGoneError(hash, false);
    const look = await lookOnce(client, hash, args.windowMs ?? WAIT_WINDOW_MS, args.stopAfterMs !== undefined);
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
    if (trackingEnded(sent, confirmed, unseen, args.nonceBefore ?? null)) {
      // Its nonce is used, or nothing reports it. Either this is the receipt arriving, or the page cannot follow it.
      const receipt = await receiptAfterNonce(client, hash, pauseMs);
      if (receipt) return { receipt, hash };
      throw new TransactionGoneError(hash, false);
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
  if (typeof gasPrice !== "bigint" || gasPrice <= baseFee) return null;
  const tip = gasPrice - baseFee;
  return { maxFeePerGas: 2n * baseFee + tip, maxPriorityFeePerGas: tip };
}
