import { BaseError } from "viem";

/**
 * The RPC provider does not keep the old blocks a read needs. Some providers
 * prune history (EIP-4444) and answer a request for older logs with error
 * 4444, "pruned history unavailable"; a public endpoint can be a mix of nodes,
 * so the same request works one time and fails the next. Reads that scan
 * events need logs back to the instance's start block. Same name and code as
 * the SDK's `HistoryUnavailableError` (`HISTORY_UNAVAILABLE`).
 *
 * The pages show this as "the data provider cannot serve the history this page
 * needs", never as an empty list: no bids, no payees or nothing owed would be
 * a wrong answer.
 */
export class HistoryUnavailableError extends Error {
  readonly code = "HISTORY_UNAVAILABLE";
  /** For the pages' error lines (TxStatus, StepRunner). */
  readonly errorName = "historyUnavailable";
  /** The block range refused, when known. */
  readonly fromBlock: bigint | null;
  readonly toBlock: bigint | null;
  constructor(fromBlock: bigint | null, toBlock: bigint | null, options?: ErrorOptions) {
    super(
      fromBlock !== null && toBlock !== null
        ? `The RPC provider does not serve logs for blocks ${fromBlock} to ${toBlock}: it has pruned that history.`
        : "The RPC provider does not serve the old transaction this read needs: it has pruned that history.",
      options
    );
    this.name = "HistoryUnavailableError";
    this.fromBlock = fromBlock;
    this.toBlock = toBlock;
  }
}

/** Whether a provider's error says it has pruned the history asked for (EIP-4444: code 4444). */
export function isPrunedHistory(error: unknown): boolean {
  if (!(error instanceof BaseError)) return false;
  if (error.walk((cause) => (cause as { code?: unknown } | null)?.code === 4444) !== null) return true;
  return /pruned history|history (is )?(unavailable|pruned)/i.test(`${error.details} ${error.message}`);
}

/**
 * For a `.catch` that turns a failed read into "nothing": a history failure is
 * passed on instead, so the page says the provider cannot serve the history
 * rather than showing an empty list.
 */
export function unlessHistory<T>(fallback: T): (error: unknown) => T {
  return (error) => {
    if (error instanceof HistoryUnavailableError) throw error;
    return fallback;
  };
}

const listeners = new Set<() => void>();
let seen = false;

/** Records that a read on this page failed for lack of history, for the page's notice. */
export function noteHistoryUnavailable(): void {
  if (seen) return;
  seen = true;
  for (const listener of listeners) listener();
}

/** Whether a read on this page has failed for lack of history (since the page loaded). */
export function historyUnavailableSeen(): boolean {
  return seen;
}

export function onHistoryUnavailable(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
