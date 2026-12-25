import { HistoryUnavailableError as SdkHistoryUnavailableError, isStreamSdkError } from "@6529-collections/stream-sdk";
import { BaseError } from "viem";

/**
 * The RPC provider does not keep the old blocks a read needs. Some providers
 * prune history (EIP-4444) and answer a request for older logs with error
 * 4444, "pruned history unavailable"; a public endpoint can be a mix of nodes,
 * so the same request works one time and fails the next. Reads that scan
 * events need logs back to the instance's start block.
 *
 * The SDK's `HistoryUnavailableError` (code `HISTORY_UNAVAILABLE`), with the
 * `errorName` the error lines (TxStatus, StepRunner) look up. The pages show it
 * as "the data provider cannot serve the history needed", never as an
 * empty list: no bids, no payees or nothing owed would be a wrong answer.
 */
export class HistoryUnavailableError extends SdkHistoryUnavailableError {
  readonly errorName = "historyUnavailable";
}

/** Whether an error is a history failure, thrown here or by any SDK read. */
export function isHistoryUnavailable(error: unknown): error is SdkHistoryUnavailableError {
  return isStreamSdkError(error, "HISTORY_UNAVAILABLE");
}

/**
 * Whether a provider's error says it has pruned the history asked for
 * (EIP-4444: code 4444). The SDK applies the same test inside its log scans
 * but does not export it; readStartItem needs it for transactions.
 */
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
    if (isHistoryUnavailable(error)) throw error;
    return fallback;
  };
}

const listeners = new Set<() => void>();
let seen = false;

/** Records that a read failed for lack of history, for the notice the layout shows. */
export function noteHistoryUnavailable(): void {
  if (seen) return;
  seen = true;
  for (const listener of listeners) listener();
}

/** Whether a read has failed for lack of history since the page loaded. */
export function historyUnavailableSeen(): boolean {
  return seen;
}

export function onHistoryUnavailable(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
