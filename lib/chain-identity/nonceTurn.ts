import type { ChainDraftRequest } from "./gateway";
import { namespaceOf } from "./nonceRecord";

/**
 * Writes in one nonce namespace take turns, from the draft to the submit's
 * answer. A draft that starts before the last write's submit has answered
 * would ask for the same nonce (nonceRecord.ts). A turn covers the draft,
 * the signature and the submit, never the wait for a block. Where the
 * browser has Web Locks, its other tabs take the same turns.
 *
 * A turn ends a minute after the write got it at the latest, so a wallet
 * prompt left open doesn't hold the next write for good. The writes queued
 * behind it still go one at a time.
 *
 * Some writes wait on the person between their draft and their submit, and
 * take no turn: useChainAction drafts at its prepare step and submits at
 * confirm, the Transactions page drafts and signs at Sign, and the profile
 * document writer (profileDocWriter.ts) can ask the wallet to sign the
 * document and then the draft. They still ask for the nonce and keep it,
 * and a draft whose nonce a later write took isn't submitted
 * (`submitSigned` in operation.ts).
 */

/** The longest one write holds its namespace's turn. */
const TURN_MS = 60_000;

/** The longest a write waits for its turn: a guard, should a turn never end. */
const WAIT_CAP_MS = 5 * 60_000;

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
  let grant: () => void = () => undefined;
  const granted = new Promise<void>((resolve) => {
    grant = resolve;
  });
  // The turn lasts until the write's submit answers, or a minute.
  const turn = granted.then(() => atMost(mine, TURN_MS));
  const before = lastTurn.get(key) ?? Promise.resolve();
  lastTurn.set(key, turn);
  try {
    await atMost(before, WAIT_CAP_MS);
    await acrossTabs(`6529.chainNonce.${key}`, turn, WAIT_CAP_MS);
    grant();
    return await write(endTurn);
  } finally {
    grant();
    endTurn();
    if (lastTurn.get(key) === turn) {
      lastTurn.delete(key);
    }
  }
}
