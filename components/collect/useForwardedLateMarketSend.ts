"use client";

import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import { DESKTOP_LATE_TRANSACTION_EVENT } from "@/services/desktop/desktopBrowserWallet";
import { useEffect, useRef } from "react";
import { usePublicClient } from "wagmi";
import {
  marketOperationSendAttempt,
  verifyRecoveredMarketTransaction,
} from "./market-send-recovery";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

/**
 * 6529 Desktop's browser forwarding can report a transaction the browser
 * wallet sent after the app's request ended (cancelled, expired, a new
 * page). When it is this operation's open send (same sender, chain, call
 * and value, not older than the send), it is reconciled like a pasted
 * hash; any other transaction is ignored.
 */
export function useForwardedLateMarketSend(
  operation: ApiMarketOperation | null,
  recover: (operation: ApiMarketOperation, hash: string) => Promise<void>
): void {
  const client = usePublicClient({ chainId: 1 });
  const latestRecover = useRef(recover);
  useEffect(() => {
    latestRecover.current = recover;
  });
  useEffect(() => {
    if (!client || !operation) return undefined;
    const listener = (event: Event) => {
      const detail: unknown = (event as CustomEvent<unknown>).detail;
      if (
        !isRecord(detail) ||
        detail["chainId"] !== 1 ||
        typeof detail["hash"] !== "string"
      )
        return;
      const hash = detail["hash"];
      const attempt = marketOperationSendAttempt(operation);
      if (!attempt) return;
      verifyRecoveredMarketTransaction(client, operation, attempt, hash)
        .then(() => latestRecover.current(operation, hash))
        .catch(() => undefined);
    };
    globalThis.addEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    return () =>
      globalThis.removeEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
  }, [client, operation]);
}
