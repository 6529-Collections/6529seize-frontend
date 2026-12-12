/**
 * How long a delegation set on the 6529 Network may last. Under the
 * identity rules in force today, DELEGATION_SET's handler refuses any use
 * case but the primary address (997) whose `expiry` isn't a term: 0
 * (never), a time already past, or more than 366 days after the block
 * (0x2123 DELEGATION_TERM). The handler refuses it, so its fee is charged.
 * The chain's own rule: chain-tx identity_extras.rs `term_ok` and
 * `MAX_TERM_S`; the handler's check: chain-exec handlers/identity_extras.rs
 * `delegation_set_rules`.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The longest term: 366 days (`MAX_TERM_S`, 31,622,400 seconds). */
export const MAX_TERM_DAYS = 366;

/** The term the form starts with: a year. */
export const DEFAULT_TERM_DAYS = 365;

/** The use case with no term: the primary address. */
export const NO_TERM_USE_CASE = 997;

/**
 * The gateway drafts a transaction valid for an hour by default, so a block
 * that long after signing may still take it: the end must still be ahead
 * then.
 */
export const DRAFT_VALID_MS = 60 * 60 * 1000;

/** A UTC day as yyyy-mm-dd. */
const dayText = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** 00:00 UTC of the day `ms` falls on. */
const dayStart = (ms: number): number => Math.floor(ms / DAY_MS) * DAY_MS;

/** Unix seconds at 00:00 UTC of a yyyy-mm-dd date, or null for any other text. */
export function expiryOfDate(date: string): bigint | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) ? BigInt(ms / 1000) : null;
}

/**
 * Whether `expiry` (Unix seconds) is a term the chain takes for a
 * delegation signed at `nowMs`: after the latest block that may take it
 * (an hour on) and at most 366 days after the earliest (now). The chain
 * takes any expiry for the primary address; the form still asks for 0
 * (no end) or a time ahead, since one already past would end it at once.
 */
export function termAllowed(
  useCase: number,
  expiry: bigint,
  nowMs: number
): boolean {
  const expiryMs = Number(expiry) * 1000;
  if (useCase === NO_TERM_USE_CASE) {
    return expiry === 0n || expiryMs > nowMs;
  }
  return (
    expiry !== 0n &&
    expiryMs > nowMs + DRAFT_VALID_MS &&
    expiryMs - nowMs <= MAX_TERM_DAYS * DAY_MS
  );
}

/**
 * The dates the form offers, as yyyy-mm-dd at 00:00 UTC: the first whose
 * start is more than an hour away, the last 366 days from today, and the
 * one it starts with, a year from today.
 */
export function termDates(nowMs: number): {
  readonly first: string;
  readonly last: string;
  readonly start: string;
} {
  const today = dayStart(nowMs);
  const tomorrow = today + DAY_MS;
  const first =
    tomorrow > nowMs + DRAFT_VALID_MS ? tomorrow : tomorrow + DAY_MS;
  return {
    first: dayText(first),
    last: dayText(today + MAX_TERM_DAYS * DAY_MS),
    start: dayText(today + DEFAULT_TERM_DAYS * DAY_MS),
  };
}
