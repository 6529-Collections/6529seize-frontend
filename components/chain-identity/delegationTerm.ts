import { PRIMARY_ADDRESS_USE_CASE } from "@/components/delegation/delegation-constants";
import type { ChainDraft } from "@/lib/chain-identity/gateway";

/**
 * The 6529 Network's term rule for DELEGATION_SET (`term_ok`): every use case
 * but Primary Address (997) needs an expiry that isn't 0, is later than the
 * block's time, and is at most MAX_TERM_S (366 days) after it. Its refusal,
 * 0x2123 DELEGATION_TERM, comes from a block and still takes the fee, so this
 * site checks the expiry before anything is signed, with two margins:
 *
 * - Lower: a signed change can run until its header's expiresAt, and the
 *   6529 Network takes a window (expiresAt less notBefore) of at most a day.
 *   So the expiry is later than a day from now, and later than the draft's
 *   own expiresAt once there is a draft.
 * - Upper: this device's clock can run ahead of the 6529 Network's, so the
 *   expiry stays a day inside the 366 days.
 *
 * A date means 00:00 UTC of that day. A dated Primary Address delegation
 * keeps the same bounds, though the 6529 Network doesn't check its term: it
 * can be set to never expire instead.
 */

const DAY_MS = 86_400_000;
/** MAX_TERM_S: the longest term the 6529 Network takes. */
const MAX_TERM_MS = 366 * DAY_MS;
/** The longest a signed change can wait to run (the chain's MAX_VALIDITY_MS). */
const SIGNED_WINDOW_MS = DAY_MS;
/** The margin for this device's clock running ahead of the 6529 Network's. */
const CLOCK_MARGIN_MS = DAY_MS;

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a use case needs an end date: every one but Primary Address. */
export const delegationNeedsTerm = (useCase: number): boolean =>
  useCase !== PRIMARY_ADDRESS_USE_CASE.use_case;

/** Seconds at 00:00 UTC of a yyyy-mm-dd date, or null. */
export function expiryFromDate(date: string): bigint | null {
  if (!CALENDAR_DATE.test(date)) {
    return null;
  }
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) ? BigInt(ms / 1000) : null;
}

/** The expiry has to be later than this (ms). */
const earliestMs = (nowMs: number, deadlineMs: number | undefined): number =>
  Math.max(nowMs + SIGNED_WINDOW_MS, deadlineMs ?? 0);

/** The expiry can be this at the latest (ms). */
const latestMs = (nowMs: number): number =>
  nowMs + MAX_TERM_MS - CLOCK_MARGIN_MS;

const utcMidnightAtOrBefore = (ms: number): number =>
  Math.floor(ms / DAY_MS) * DAY_MS;

const calendarDate = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 10);

/** The first and the last day the date picker offers, as yyyy-mm-dd. */
export function delegationDateBounds(nowMs: number): {
  readonly min: string;
  readonly max: string;
} {
  return {
    min: calendarDate(
      utcMidnightAtOrBefore(earliestMs(nowMs, undefined)) + DAY_MS
    ),
    max: calendarDate(utcMidnightAtOrBefore(latestMs(nowMs))),
  };
}

/**
 * Whether the 6529 Network takes this expiry (seconds; 0 is never) for this
 * use case, with the margins above. `deadlineMs`: the draft's expiresAt.
 */
export function delegationExpiryOk(
  useCase: number,
  expirySeconds: bigint,
  nowMs: number,
  deadlineMs?: number
): boolean {
  if (expirySeconds === 0n) {
    return !delegationNeedsTerm(useCase);
  }
  const expiryMs = Number(expirySeconds) * 1000;
  return (
    expiryMs > earliestMs(nowMs, deadlineMs) && expiryMs <= latestMs(nowMs)
  );
}

/** The draft's signed expiresAt (Unix ms): the last moment it can run. */
export function draftDeadlineMs(draft: ChainDraft): number | undefined {
  const header = draft.typedData.message["header"];
  const value =
    typeof header === "object" && header !== null
      ? Number((header as Readonly<Record<string, unknown>>)["expiresAt"])
      : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : undefined;
}
