import "@/i18n/namespaces/transactions";

import {
  isSay,
  type DoBody,
  type DoContext,
  type DoEntry,
  type DoFound,
  type DoSay,
} from "./entry";

/**
 * An entry's check at review (entry.ts `DoEntry.check`): the screen runs
 * it once for the body shown, after the reads, the link's params and each
 * pick's own read, and asks for no draft until it comes back clear. The
 * screen runs it under the body it checks (its signal is that body's), so
 * a change to the body stops it and starts it again for the new one.
 */

/**
 * What the check came to:
 * - clear: it found nothing to refuse, or the entry has no check;
 * - refused: its words, and nothing is signed;
 * - unchecked: it couldn't read what it needed (it threw), it gave
 *   something that is neither null nor words, or its answer couldn't be
 *   read, so the screen says it couldn't check, and nothing is signed;
 * - stopped: the body changed before or while it ran, so its answer is
 *   about a body no longer shown, and never shows.
 */
type CheckAnswer =
  | { readonly kind: "clear" }
  | { readonly kind: "refused"; readonly say: DoSay }
  | { readonly kind: "unchecked"; readonly say: DoSay }
  | { readonly kind: "stopped" };

const CLEAR: CheckAnswer = { kind: "clear" };
const STOPPED: CheckAnswer = { kind: "stopped" };
const UNCHECKED: CheckAnswer = {
  kind: "unchecked",
  say: { words: "transactions.doCheck.unchecked" },
};

/** Whether the body checked has changed since (read afresh each time). */
const stopped = (signal: AbortSignal): boolean => signal.aborted;

/** The entry's check of `body`, run under `ctx.signal`. */
export async function reviewCheck(
  entry: Pick<DoEntry, "check">,
  body: DoBody,
  reads: unknown,
  ctx: DoContext,
  found: DoFound
): Promise<CheckAnswer> {
  // A body no longer shown stops, with a check or without one.
  if (stopped(ctx.signal)) {
    return STOPPED;
  }
  if (entry.check === undefined) {
    return CLEAR;
  }
  try {
    const answer: unknown = await entry.check(body, reads, ctx, found);
    if (stopped(ctx.signal)) {
      return STOPPED;
    }
    if (answer === null) {
      return CLEAR;
    }
    // Inside the try: reading an answer that throws is an unchecked one.
    return isSay(answer) ? { kind: "refused", say: answer } : UNCHECKED;
  } catch {
    return stopped(ctx.signal) ? STOPPED : UNCHECKED;
  }
}
