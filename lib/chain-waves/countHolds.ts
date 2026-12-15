import type { ChainSettlement } from "./settlement";

/**
 * The counts this browser signed that no block has taken yet, each for a
 * decision's result. A count is held from the wallet's signature until a
 * block takes it or its signed expiry passes. While one is held, no page,
 * tab or reload of this browser sends a second count for that result: both
 * could land, and the late one would be refused with its fee still taken.
 * The holds are kept in this browser's storage; where storage is blocked,
 * this tab keeps them.
 */

const STORAGE_KEY = "6529.chainWaves.countHolds.v1";

/**
 * How long a count's draft stays open. A count that lands after someone
 * else closed the result is refused with its fee taken, so the window is
 * short: 10 minutes, as 6529 Desktop's settle vectors sign. No hold lasts
 * longer than that from now.
 */
export const SETTLE_WINDOW_MS = 600_000;

interface CountHold {
  /** The decision's chain id, lowercase. */
  readonly decisionId: string;
  /** The result the count is for, from 0. */
  readonly occurrence: number;
  /** The entries the result had scored when the wallet signed. */
  readonly scored: number;
  /** The count's signed expiry (ms): no block at or after it takes it. */
  readonly expiresAt: number;
}

const listeners = new Set<() => void>();
/** The holds as stored, while storage refuses them; null otherwise. */
let unstored: string | null = null;

const isHold = (value: unknown): value is CountHold => {
  const hold = value as Partial<CountHold> | null;
  return (
    typeof hold === "object" &&
    hold !== null &&
    typeof hold.decisionId === "string" &&
    Number.isSafeInteger(hold.occurrence) &&
    Number.isSafeInteger(hold.scored) &&
    Number.isSafeInteger(hold.expiresAt)
  );
};

/** The holds as stored, as one string, which the pages read and compare. */
export function countHoldsSnapshot(): string | null {
  if (unstored !== null) {
    return unstored;
  }
  try {
    return globalThis.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function holdsOf(raw: string | null): CountHold[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isHold) : [];
  } catch {
    return [];
  }
}

function save(holds: readonly CountHold[]): void {
  const raw = holds.length === 0 ? null : JSON.stringify(holds);
  try {
    if (raw === null) {
      globalThis.localStorage.removeItem(STORAGE_KEY);
    } else {
      globalThis.localStorage.setItem(STORAGE_KEY, raw);
    }
    unstored = null;
  } catch {
    // Storage blocked or full: this tab still holds what it signed.
    unstored = raw ?? "[]";
  }
  for (const listener of [...listeners]) {
    listener();
  }
}

const isFor = (hold: CountHold, settlement: ChainSettlement): boolean =>
  hold.decisionId === settlement.decisionId.toLowerCase() &&
  hold.occurrence === settlement.occurrence;

/**
 * Holds the count the wallet just signed for the result `settlement` reads,
 * until `expiresAt`. Holds whose time has passed go.
 */
export function holdCount(
  settlement: ChainSettlement,
  expiresAt: number,
  nowMs: number = Date.now()
): void {
  const kept = holdsOf(countHoldsSnapshot()).filter(
    (hold) => hold.expiresAt > nowMs && !isFor(hold, settlement)
  );
  save([
    ...kept,
    {
      decisionId: settlement.decisionId.toLowerCase(),
      occurrence: settlement.occurrence,
      scored: settlement.scored,
      expiresAt,
    },
  ]);
}

/**
 * Lets the count that held the result until `expiresAt` go: a block took
 * it, or it surely won't land. Only that hold goes, so a count that ends
 * never lets go of another page's or tab's hold. Holds whose time has
 * passed go too.
 */
export function releaseCount(
  settlement: ChainSettlement,
  expiresAt: number,
  nowMs: number = Date.now()
): void {
  const holds = holdsOf(countHoldsSnapshot());
  const kept = holds.filter(
    (hold) =>
      hold.expiresAt > nowMs &&
      !(isFor(hold, settlement) && hold.expiresAt === expiresAt)
  );
  if (kept.length !== holds.length) {
    save(kept);
  }
}

/**
 * Until when a count this browser signed holds the next count of the
 * result `head` reads; null with none. A hold stands while its time hasn't
 * passed and the head still reads the result where it stood at the
 * signature. Once the head has moved on, a block took a count: the result
 * is closed, or more of it is scored, and nothing is held. A hold that
 * expires further off than a count's window from now doesn't stand either:
 * it was signed while this computer's clock was set wrong.
 */
export function countHeldUntil(
  head: ChainSettlement | null,
  nowMs: number,
  raw: string | null = countHoldsSnapshot()
): number | null {
  if (!head?.due) {
    return null;
  }
  const hold = holdsOf(raw).find(
    (item) =>
      isFor(item, head) &&
      item.expiresAt > nowMs &&
      item.expiresAt <= nowMs + SETTLE_WINDOW_MS &&
      head.scored <= item.scored
  );
  return hold?.expiresAt ?? null;
}

/**
 * Hears the holds change, in this tab or another tab of this browser;
 * returns the unsubscribe.
 */
export function subscribeCountHolds(listener: () => void): () => void {
  listeners.add(listener);
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      listener();
    }
  };
  globalThis.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener("storage", fromOtherTab);
  };
}
