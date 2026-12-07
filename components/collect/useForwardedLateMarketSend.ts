"use client";

import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import { DESKTOP_LATE_TRANSACTION_EVENT } from "@/services/desktop/desktopBrowserWallet";
import { DESKTOP_LATE_TRANSACTIONS_KEY } from "@/lib/desktop/wallet-market/late";
import { useEffect, useRef, useState } from "react";
import { usePublicClient } from "wagmi";
import {
  readKeptLateTransactions,
  readReleasedForwardedSends,
  type ReleasedForwardedSend,
} from "./market-forwarded-send";
import type { MarketSendAttempt } from "./market-send-attempt";
import {
  marketOperationSendAttempt,
  verifyRecoveredMarketTransaction,
} from "./market-send-recovery";

/** A late hash may belong to a send this long before it was reported. */
const MATCH_WINDOW_MS = 20 * 60 * 1000;

const isMismatch = (error: unknown): boolean =>
  error instanceof Error && error.message === "MARKET_REVIEW_MISMATCH";

type Match = "matched" | "other" | "unmatched";
type ReadClient = Parameters<typeof verifyRecoveredMarketTransaction>[0];

/** Whether a late hash is this send's ("unmatched": the node cannot tell yet). */
async function verifies(
  client: ReadClient,
  owner: { readonly wallet: string },
  attempt: MarketSendAttempt,
  hash: string
): Promise<Match> {
  try {
    await verifyRecoveredMarketTransaction(client, owner, attempt, hash);
    return "matched";
  } catch (error) {
    return isMismatch(error) ? "other" : "unmatched";
  }
}

/** Whether a late hash belongs to one of the released sends. */
async function matchReleased(
  client: ReadClient,
  released: readonly ReleasedForwardedSend[],
  hash: string,
  at: number
): Promise<Match> {
  let result: Match = "other";
  for (const record of released) {
    if (at < record.releasedAt - MATCH_WINDOW_MS) continue;
    const match = await verifies(
      client,
      { wallet: record.wallet },
      record.attempt,
      hash
    );
    if (match === "matched") return match;
    if (match === "unmatched") result = match;
  }
  return result;
}

/**
 * The kept late reports plus the one an event carries (keeping it in
 * storage loads lazily, so it may not be there yet).
 */
function lateReports(
  event?: Event
): readonly { readonly hash: string; readonly at: number }[] {
  const kept = readKeptLateTransactions(DESKTOP_LATE_TRANSACTIONS_KEY);
  const detail: unknown =
    event instanceof CustomEvent ? (event.detail as unknown) : undefined;
  if (typeof detail !== "object" || detail === null) return kept;
  const { hash, chainId } = detail as Record<string, unknown>;
  if (typeof hash !== "string" || chainId !== 1) return kept;
  if (kept.some((item) => item.hash === hash)) return kept;
  return [...kept, { hash, at: Date.now() }];
}

/**
 * 6529 Desktop's browser forwarding can report a transaction the browser
 * wallet sent after the app's request ended (cancelled, expired, a new
 * page, or answered in the browser). The reports are kept for a day.
 *
 * - When one is this operation's open send (same sender, chain, call and
 *   value, not older than the send), it is reconciled like a pasted hash.
 * - When one matches a send the app released on an answer (for this
 *   operation, or for the same listing), the trade is blocked and the hash
 *   returned: the purchase may have gone through after all.
 * - A report the read node cannot see yet is kept and checked again; until
 *   then `unmatched` is true, and nothing is released.
 */
export function useForwardedLateMarketSend(
  operation: ApiMarketOperation | null,
  recover: (operation: ApiMarketOperation, hash: string) => Promise<void>,
  orderHash: string | null = null
): { readonly blockedHash: string | null; readonly unmatched: boolean } {
  const client = usePublicClient({ chainId: 1 });
  const latestRecover = useRef(recover);
  const [blockedHash, setBlockedHash] = useState<string | null>(null);
  const [unmatched, setUnmatched] = useState(false);
  useEffect(() => {
    latestRecover.current = recover;
  });
  useEffect(() => {
    if (!client) return undefined;
    let active = true;
    const check = async (event?: Event) => {
      const late = lateReports(event);
      const released = readReleasedForwardedSends().filter(
        (record) =>
          record.operationId === operation?.id ||
          (orderHash !== null && record.orderHash === orderHash)
      );
      const attempt = operation
        ? marketOperationSendAttempt(operation)
        : undefined;
      let stillUnmatched = false;
      for (const { hash, at } of late) {
        const releasedMatch = await matchReleased(client, released, hash, at);
        if (releasedMatch === "matched" && active) setBlockedHash(hash);
        const open =
          operation && attempt
            ? await verifies(client, operation, attempt, hash)
            : "other";
        if (open === "matched" && operation)
          await latestRecover.current(operation, hash);
        stillUnmatched ||= [releasedMatch, open].includes("unmatched");
      }
      if (active) setUnmatched(stillUnmatched);
    };
    void check();
    const listener = (event: Event) => {
      void check(event);
    };
    globalThis.addEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    return () => {
      active = false;
      globalThis.removeEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    };
  }, [client, operation, orderHash]);
  return { blockedHash, unmatched };
}
