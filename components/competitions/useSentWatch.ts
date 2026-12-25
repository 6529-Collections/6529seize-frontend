import { useCallback, useEffect, useRef } from "react";
import {
  lostFrom,
  newReader,
  sharedRead,
  stampRead,
  withdrawRead,
  type SentStage,
  type StepOne,
} from "@/lib/chain-waves/decisionNote";
import { hidden } from "./chainDecisionSteps";

/**
 * How often, and how many times, a visible page reads a step 1 sent but not
 * in a block; then SLOWER times as often, until a read can say whether it
 * can't land any more (`stepOneLost`). A read another tab made less than
 * one wait ago (SENT_CHECK_MS at least) is taken instead.
 */
export const SENT_CHECK_MS = 15_000;
const SENT_CHECKS = 40;
const SLOWER = 20;
/**
 * Past the hour after step 1's time, how many times a read with no answer is
 * tried again.
 */
const FAILED_RETRIES = 3;

/**
 * The publisher's watch of a step 1 sent but not in a block: `sentRead`
 * takes each read's stage and says whether the watch is over. `stopReads`
 * ends the watch; `unmounted` is set once the page is closed.
 */
export function useSentWatch(
  remember: string | undefined,
  checkEveryMs: number,
  sentRead: (sent: StepOne, stage: SentStage, wasRefused: boolean) => boolean
) {
  /**
   * Each watch's own token: an earlier watch stops when a later one starts,
   * a publish begins, or the page closes.
   */
  const watching = useRef(0);
  const sentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  /** Ends a watch's wait for a hidden page to be shown again. */
  const unpark = useRef<(() => void) | null>(null);
  /** Takes back the watch's read stamp while its read is still under way. */
  const withdraw = useRef<(() => void) | null>(null);
  /** Set once the page is closed: a read begun before then stops there. */
  const unmounted = useRef(false);
  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);
  const stopReads = useCallback(() => {
    watching.current += 1;
    clearTimeout(sentTimer.current);
    unpark.current?.();
    unpark.current = null;
    withdraw.current?.();
    withdraw.current = null;
  }, []);
  useEffect(() => stopReads, [stopReads]);
  /**
   * Reads a step 1 sent but not in a block until a block holds it final or
   * it can't land any more (`sentRead`). Only a visible page reads: a
   * hidden one reads once when it's shown again, and those waits don't
   * count. A read another tab made less than one wait ago is taken rather
   * than made again, so N tabs make one read a wait.
   */
  const watchSent = useCallback(
    (sent: StepOne, wasRefused = false) => {
      stopReads();
      // A write that ends after the page closed starts no reads there.
      if (unmounted.current) {
        return;
      }
      const token = watching.current;
      const reader = newReader();
      // A page the browser closes stops no watch, so its read is taken back
      // as the page goes, too.
      const leave = () => withdrawRead(sent.createTxId, reader);
      globalThis.addEventListener("pagehide", leave);
      withdraw.current = () => {
        globalThis.removeEventListener("pagehide", leave);
        leave();
      };
      const lostAt = lostFrom(sent.expiresAt);
      let checks = 0;
      let retries = 0;
      const live = () => watching.current === token;
      const after = (ms: number) => {
        sentTimer.current = setTimeout(() => {
          void check().catch(() => undefined);
        }, ms);
      };
      /** The wait between reads now: slower after SENT_CHECKS of them. */
      const pace = () =>
        checks < SENT_CHECKS ? checkEveryMs : checkEveryMs * SLOWER;
      const next = (failed: boolean) => {
        checks += 1;
        // Both phases end once the hour past step 1's time is over; a read
        // with no answer then is tried again at the slower pace.
        const open = lostAt === null || Date.now() <= lostAt;
        if (!open && failed && retries < FAILED_RETRIES) {
          retries += 1;
          after(checkEveryMs * SLOWER);
        } else if (open && (checks < SENT_CHECKS || lostAt !== null)) {
          after(pace());
        }
      };
      const check = async (): Promise<void> => {
        if (!live()) {
          return;
        }
        if (hidden()) {
          const shown = () => {
            if (!hidden()) {
              unpark.current?.();
              unpark.current = null;
              void check().catch(() => undefined);
            }
          };
          document.addEventListener("visibilitychange", shown);
          unpark.current = () =>
            document.removeEventListener("visibilitychange", shown);
          return;
        }
        // Another tab's read counts for one wait at this page's pace, and
        // for SENT_CHECK_MS at least.
        const shared = sharedRead(
          remember,
          sent.createTxId,
          reader,
          Math.max(SENT_CHECK_MS, pace())
        );
        let stage = shared?.checked ?? null;
        if (shared === null) {
          stampRead(remember, sent.createTxId, reader, null);
          const { sentStepOne } = await import(
            "@/lib/chain-waves/decisionWriters"
          );
          stage = await sentStepOne(sent.createTxId).catch(() => null);
          if (!live()) {
            return;
          }
          if (stage !== null) {
            stampRead(remember, sent.createTxId, reader, stage);
          }
        }
        if (stage !== null && sentRead(sent, stage, wasRefused)) {
          return;
        }
        next(stage === null);
      };
      after(checkEveryMs);
    },
    [checkEveryMs, remember, sentRead, stopReads]
  );
  return { stopReads, unmounted, watchSent };
}
