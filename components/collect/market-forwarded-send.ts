import type { Address, PublicClient } from "viem";

/**
 * 6529 Desktop's browser forwarding: a market send that ends in the app
 * (cancelled, expired, signed out) may still be sent from the browser, so
 * the send attempt stays open ("may have submitted"). Before asking the
 * wallet, the app records the account's next nonce and the time. Once the
 * browser can no longer answer, an unchanged nonce shows that nothing was
 * sent from the account at all, and the attempt can be released.
 */

/**
 * The wallet request for a reviewed market transaction: with the reviewed
 * gas ceilings, or, through 6529 Desktop's browser forwarding (which sends
 * no gas or fee fields), without them; the browser wallet then sets them.
 */
export function marketWalletRequest<R extends object, F extends object>(
  request: R,
  fees: F,
  walletSetsFees: boolean
): R | (R & F) {
  return walletSetsFees ? request : { ...request, ...fees };
}

/** Recorded before the forwarded request opens. */
interface ForwardedSendRecord {
  /** The account's next nonce (pending) before the request. */
  readonly nonce: number;
  /** When the request was made (ms). */
  readonly startedAt: number;
}

/**
 * How long a forwarded request can still bring a hash back: its 5-minute
 * lifetime plus 6529 Desktop's 15-minute late window.
 */
const FORWARDED_ANSWER_WINDOW_MS = 20 * 60 * 1000;

const key = (attemptId: string) => `6529-market-forwarded:${attemptId}`;

const isRecord = (value: unknown): value is ForwardedSendRecord =>
  typeof value === "object" &&
  value !== null &&
  Number.isSafeInteger((value as Record<string, unknown>)["nonce"]) &&
  Number.isSafeInteger((value as Record<string, unknown>)["startedAt"]);

export function recordForwardedSend(
  attemptId: string,
  record: ForwardedSendRecord
): void {
  try {
    localStorage.setItem(key(attemptId), JSON.stringify(record));
  } catch {
    // Without the record, only a transaction hash resolves the attempt.
  }
}

export function readForwardedSend(
  attemptId: string
): ForwardedSendRecord | null {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(key(attemptId)) ?? "null"
    );
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearForwardedSend(attemptId: string): void {
  try {
    localStorage.removeItem(key(attemptId));
  } catch {
    // Nothing to clear.
  }
}

/** What the "nothing was sent" check found. */
export type ForwardedSendCheck =
  /** Released: the account sent nothing since the request. */
  | "released"
  /** The browser could still answer: check again later. */
  | "tooEarly"
  /** The account sent a transaction since: its hash resolves the attempt. */
  | "sent"
  /** The chain could not be read. */
  | "unavailable"
  /** No record for this send (not forwarded here, or storage was lost). */
  | "none";

/**
 * Whether the account sent nothing since the record: the browser can no
 * longer answer, and both its mined and its pending nonce still equal the
 * recorded one.
 */
export async function forwardedSendWasQuiet(
  client: Pick<PublicClient, "getTransactionCount">,
  account: Address,
  record: ForwardedSendRecord,
  now: number
): Promise<"quiet" | "tooEarly" | "sent" | "unavailable"> {
  if (now - record.startedAt < FORWARDED_ANSWER_WINDOW_MS) return "tooEarly";
  try {
    const [latest, pending] = await Promise.all([
      client.getTransactionCount({ address: account, blockTag: "latest" }),
      client.getTransactionCount({ address: account, blockTag: "pending" }),
    ]);
    return latest === record.nonce && pending === record.nonce
      ? "quiet"
      : "sent";
  } catch {
    return "unavailable";
  }
}
