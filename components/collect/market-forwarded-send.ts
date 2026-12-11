import { ApiMarketKind } from "@/generated/models/ApiMarketKind";
import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import type { Address, PublicClient } from "viem";
import {
  readTabDurable,
  removeTabDurable,
  writeTabDurable,
} from "@/lib/storage/tab-durable-storage";
import type { MarketSendAttempt } from "./market-send-attempt";

/**
 * 6529 Desktop's browser forwarding: a market send that ends in the app
 * (cancelled, expired, signed out) may still be sent from the browser, so
 * the send attempt stays open ("may have submitted"). Before asking the
 * wallet, the app records the account's next nonce and the time. Once the
 * browser can no longer answer, the user confirms the wallet shows nothing
 * open or pending, and one node's mined and pending counts are unchanged,
 * the attempt can be released. That is not a proof: a prompt still open in
 * the wallet could send later, so a late report for a released send blocks
 * the trade (`useForwardedLateMarketSend`).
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
  /** The account's next nonce before the request (mined and pending agreed). */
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
  // Without the record, only a transaction hash resolves the attempt.
  writeTabDurable(key(attemptId), JSON.stringify(record));
}

export function readForwardedSend(
  attemptId: string
): ForwardedSendRecord | null {
  try {
    const value: unknown = JSON.parse(readTabDurable(key(attemptId)) ?? "null");
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearForwardedSend(attemptId: string): void {
  removeTabDurable(key(attemptId));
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
  /** 6529 Desktop reported a transaction that could not be matched yet. */
  | "lateUnmatched"
  /** No record for this send (not forwarded here, the nonce could not be read, or storage was lost). */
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

/**
 * A forwarded market send the app released on an answer (the browser page's
 * own decline or refusal, a refusal before the browser, or the nonce
 * check). A wallet prompt could still have sent it, so a late transaction
 * that matches it blocks the trade instead of being ignored.
 */
export interface ReleasedForwardedSend {
  readonly operationId: string;
  readonly wallet: string;
  /** The listing or offer the trade fills (its order hash), if any. */
  readonly orderHash: string | null;
  /** For a buy, the item (`asset_key`): no listing of it is bought again. */
  readonly boughtAsset?: string | null;
  readonly attempt: MarketSendAttempt;
  readonly releasedAt: number;
}

/** The release record for an operation's forwarded send. */
export function releasedForwardedSend(
  operation: Pick<ApiMarketOperation, "id" | "wallet" | "kind" | "asset_key">,
  orderHash: string | null,
  attempt: MarketSendAttempt,
  releasedAt: number = Date.now()
): ReleasedForwardedSend {
  return {
    operationId: operation.id,
    wallet: operation.wallet,
    orderHash,
    boughtAsset: operation.kind === ApiMarketKind.Buy ? operation.asset_key : null,
    attempt,
    releasedAt,
  };
}

const RELEASED_KEY = "6529-market-forwarded-released";
const RELEASED_FOR_MS = 86_400_000;

const isReleased = (item: unknown): item is ReleasedForwardedSend => {
  if (typeof item !== "object" || item === null) return false;
  const fields = item as Record<string, unknown>;
  return (
    typeof fields["operationId"] === "string" &&
    typeof fields["wallet"] === "string" &&
    typeof fields["releasedAt"] === "number" &&
    typeof fields["attempt"] === "object" &&
    fields["attempt"] !== null
  );
};

/**
 * JSON from storage as a list (empty when missing or unreadable). Entries
 * leave these lists only by age or size, so a read adopts what it finds: a
 * wipe cannot bring back this tab's older list over another window's newer
 * one.
 */
function storedList(storageKey: string): unknown[] {
  try {
    const value: unknown = JSON.parse(
      readTabDurable(storageKey, { adopt: true }) ?? "[]"
    );
    return Array.isArray(value) ? (value as unknown[]) : [];
  } catch {
    return [];
  }
}

export function readReleasedForwardedSends(
  now = Date.now()
): readonly ReleasedForwardedSend[] {
  return storedList(RELEASED_KEY)
    .filter(isReleased)
    .filter((item) => now - item.releasedAt < RELEASED_FOR_MS);
}

export function recordReleasedForwardedSend(
  record: ReleasedForwardedSend
): void {
  // Without storage an open trade still sees a late event while mounted.
  const kept = readReleasedForwardedSends(record.releasedAt).slice(-15);
  writeTabDurable(RELEASED_KEY, JSON.stringify([...kept, record]));
}

interface KeptLateTransaction {
  readonly hash: string;
  readonly chainId: number;
  readonly at: number;
}

const isKeptLate = (item: unknown): item is KeptLateTransaction => {
  if (typeof item !== "object" || item === null) return false;
  const fields = item as Record<string, unknown>;
  return (
    typeof fields["hash"] === "string" &&
    fields["chainId"] === 1 &&
    typeof fields["at"] === "number"
  );
};

/** Late transactions 6529 Desktop reported (kept by the desktop wallet module). */
export function readKeptLateTransactions(
  storageKey: string
): readonly KeptLateTransaction[] {
  return storedList(storageKey).filter(isKeptLate);
}
