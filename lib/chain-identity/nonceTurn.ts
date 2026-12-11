import type { ChainDraftRequest } from "./gateway";
import { namespaceOf } from "./nonceRecord";

/**
 * Writes in one nonce namespace take turns, from the draft to the submit's
 * answer. A draft that starts before the last write's submit has answered
 * would ask for the same nonce (nonceRecord.ts). A turn covers the draft,
 * the signature and the submit, never the wait for a block. Where the
 * browser has Web Locks, its other tabs take the same turns.
 *
 * A write waits at most a minute for the one before it, then goes ahead as
 * it would without turns, so a wallet prompt left open doesn't hold the
 * next write for good.
 *
 * useChainAction drafts at its prepare step and submits at confirm, and the
 * Transactions page drafts and signs at Sign: both wait on the person in
 * between, and take no turn.
 */

/** How long a write waits for the turn before it. */
const TURN_WAIT_MS = 60_000;

/** The end of the last turn asked for in each namespace in this tab. */
const lastTurn = new Map<string, Promise<void>>();

/** Settles when `before` does, or after `ms`, whichever is first. */
function atMost(before: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    before,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, Math.max(0, ms));
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * Holds the browser's lock `name`, across its tabs, until `held` settles.
 * Settles once the lock is held, or when it can't be had within `ms`.
 */
function acrossTabs(
  name: string,
  held: Promise<void>,
  ms: number
): Promise<void> {
  const locks: LockManager | undefined =
    typeof navigator === "undefined" ? undefined : navigator.locks;
  if (locks === undefined) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const giveUp = new AbortController();
    const timer = setTimeout(() => giveUp.abort(), Math.max(0, ms));
    locks
      .request(name, { signal: giveUp.signal }, () => {
        clearTimeout(timer);
        resolve();
        return held;
      })
      .catch(() => {
        clearTimeout(timer);
        resolve();
      });
  });
}

/**
 * Runs `write` in its turn in the request's nonce namespace. `write` calls
 * `endTurn` once its submit has answered; the turn also ends when `write`
 * settles.
 */
export async function inNonceTurn<T>(
  request: ChainDraftRequest,
  write: (endTurn: () => void) => Promise<T>
): Promise<T> {
  const key = namespaceOf(request);
  if (key === null) {
    return write(() => undefined);
  }
  let endTurn: () => void = () => undefined;
  const mine = new Promise<void>((resolve) => {
    endTurn = resolve;
  });
  const before = lastTurn.get(key) ?? Promise.resolve();
  const tail = Promise.all([before, mine]).then(() => undefined);
  lastTurn.set(key, tail);
  const deadline = Date.now() + TURN_WAIT_MS;
  try {
    await atMost(before, TURN_WAIT_MS);
    await acrossTabs(`6529.chainNonce.${key}`, mine, deadline - Date.now());
    return await write(endTurn);
  } finally {
    endTurn();
    if (lastTurn.get(key) === tail) {
      lastTurn.delete(key);
    }
  }
}
