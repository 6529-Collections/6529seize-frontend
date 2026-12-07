"use client";

import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import { DESKTOP_LATE_TRANSACTION_EVENT } from "@/services/desktop/desktopBrowserWallet";
import { DESKTOP_LATE_TRANSACTIONS_KEY } from "@/lib/desktop/wallet-market/late";
import "@/i18n/namespaces/collect-forwarding";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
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
/** How often a late report the read node cannot match yet is checked again. */
export const LATE_RECHECK_MS = 15_000;
const MAX_SETTLED = 256;

const isMismatch = (error: unknown): boolean =>
  error instanceof Error && error.message === "MARKET_REVIEW_MISMATCH";

type Match = "matched" | "other" | "unmatched";
type ReadClient = Parameters<typeof verifyRecoveredMarketTransaction>[0];

/**
 * Final answers per late hash and send, so reopening a sheet does not ask
 * the read node again; "cannot tell yet" is never kept.
 */
const settled = new Map<string, Exclude<Match, "unmatched">>();

/** @api Clears the kept answers between tests. */
export function __resetForwardedLateMatchesForTests(): void {
  settled.clear();
}

/** Whether a late hash is this send's ("unmatched": the node cannot tell yet). */
async function verifies(
  client: ReadClient,
  owner: { readonly wallet: string },
  attempt: MarketSendAttempt,
  hash: string
): Promise<Match> {
  const key = [hash, owner.wallet.toLowerCase(), attempt.id, attempt.digest]
    .join(":")
    .toLowerCase();
  const known = settled.get(key);
  if (known) return known;
  let match: Exclude<Match, "unmatched">;
  try {
    await verifyRecoveredMarketTransaction(client, owner, attempt, hash);
    match = "matched";
  } catch (error) {
    if (!isMismatch(error)) return "unmatched";
    match = "other";
  }
  if (settled.size >= MAX_SETTLED) settled.clear();
  settled.set(key, match);
  return match;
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

/** What else a released send blocks besides its own operation. */
interface LateSendScope {
  /** The listing or offer the trade fills (its order hash), if any. */
  readonly orderHash: string | null;
  /** For a buy: the item (`asset_key`) and the paying wallet. */
  readonly buy: { readonly assetKey: string; readonly wallet: string } | null;
}

const NO_SCOPE: LateSendScope = { orderHash: null, buy: null };

function releasedInScope(
  operationId: string | undefined,
  scope: LateSendScope
): readonly ReleasedForwardedSend[] {
  const { orderHash, buy } = scope;
  return readReleasedForwardedSends().filter(
    (record) =>
      record.operationId === operationId ||
      (orderHash !== null && record.orderHash === orderHash) ||
      (buy !== null &&
        record.boughtAsset === buy.assetKey &&
        record.wallet.toLowerCase() === buy.wallet.toLowerCase())
  );
}

/**
 * 6529 Desktop's browser forwarding can report a transaction the browser
 * wallet sent after the app's request ended (cancelled, expired, a new
 * page, or answered in the browser). The reports are kept for a day.
 *
 * - When one is this operation's open send (same sender, chain, call and
 *   value, not older than the send), it is reconciled like a pasted hash.
 * - When one matches a send the app released on an answer (for this
 *   operation, the same listing or offer, or, for a buy, the same item
 *   bought by the same wallet from any listing), the trade is blocked and
 *   the hash returned: the transaction may have gone through after all.
 * - A report the read node cannot match yet sets `unmatched`, which also
 *   blocks the trade, and is checked again every 15 seconds.
 */
export function useForwardedLateMarketSend(
  operation: ApiMarketOperation | null,
  recover: (operation: ApiMarketOperation, hash: string) => Promise<void>,
  scope: LateSendScope = NO_SCOPE
): { readonly blockedHash: string | null; readonly unmatched: boolean } {
  const client = usePublicClient({ chainId: 1 });
  const latestRecover = useRef(recover);
  const [blockedHash, setBlockedHash] = useState<string | null>(null);
  const [unmatched, setUnmatched] = useState(false);
  useEffect(() => {
    latestRecover.current = recover;
  });
  const { orderHash } = scope;
  const buyAssetKey = scope.buy?.assetKey ?? null;
  const buyWallet = scope.buy?.wallet ?? null;
  useEffect(() => {
    if (!client) return undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const recovered = new Set<string>();
    const buy =
      buyAssetKey !== null && buyWallet !== null
        ? { assetKey: buyAssetKey, wallet: buyWallet }
        : null;
    const check = async (event?: Event) => {
      clearTimeout(timer);
      const late = lateReports(event);
      const released = releasedInScope(operation?.id, { orderHash, buy });
      const attempt = operation
        ? marketOperationSendAttempt(operation)
        : undefined;
      let blocked: string | null = null;
      let stillUnmatched = false;
      for (const { hash, at } of late) {
        const releasedMatch = await matchReleased(client, released, hash, at);
        if (releasedMatch === "matched") blocked = hash;
        const open =
          operation && attempt
            ? await verifies(client, operation, attempt, hash)
            : "other";
        const recoverKey = `${hash}:${attempt?.id ?? ""}`;
        if (open === "matched" && operation && !recovered.has(recoverKey)) {
          recovered.add(recoverKey);
          await latestRecover.current(operation, hash);
        }
        stillUnmatched ||= [releasedMatch, open].includes("unmatched");
      }
      if (!active) return;
      setBlockedHash(blocked);
      setUnmatched(stillUnmatched);
      if (stillUnmatched) {
        timer = setTimeout(() => {
          void check();
        }, LATE_RECHECK_MS);
      }
    };
    void check();
    const listener = (event: Event) => {
      void check(event);
    };
    globalThis.addEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    return () => {
      active = false;
      clearTimeout(timer);
      globalThis.removeEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    };
  }, [client, operation, orderHash, buyAssetKey, buyWallet]);
  return { blockedHash, unmatched };
}

/** Why the sheet cannot trade while a late report blocks it, if one does. */
export function forwardedLateSendReason(
  locale: SupportedLocale,
  lateSend: { readonly blockedHash: string | null; readonly unmatched: boolean }
): string | undefined {
  if (lateSend.blockedHash !== null) {
    return t(locale, "collectForwarding.lateSent", {
      hash: lateSend.blockedHash,
    });
  }
  return lateSend.unmatched
    ? t(locale, "collectForwarding.lateChecking")
    : undefined;
}
