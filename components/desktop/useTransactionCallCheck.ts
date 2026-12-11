"use client";

import { useEffect, useState } from "react";
import {
  BaseError,
  ExecutionRevertedError,
  getAddress,
  RawContractError,
} from "viem";
import { usePublicClient } from "wagmi";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { WalletRequest } from "@/lib/desktop/wallet-forwarding";
import { useCheckResult } from "./requestScopedState";

type Locale = ReturnType<typeof useBrowserLocale>;
export type TransactionRequest = Extract<
  WalletRequest,
  { readonly method: "eth_sendTransaction" }
>;

/** Send is not offered with less time left than a wallet prompt needs. */
const MIN_SEND_TIME_MS = 45_000;

export type CallCheck =
  | { readonly kind: "checking" }
  | { readonly kind: "ok" }
  /** The call reverts: sending would cost a fee and do nothing. */
  | { readonly kind: "reverted"; readonly reason: string; readonly raw: string }
  /** The node could not be asked; the user may send anyway. */
  | { readonly kind: "unavailable"; readonly raw: string };

function shortMessage(error: unknown): string {
  if (error instanceof BaseError) return error.shortMessage;
  if (error instanceof Error) return error.message;
  return String(error);
}

function isRevert(error: unknown): boolean {
  return (
    error instanceof BaseError &&
    error.walk(
      (cause) =>
        cause instanceof ExecutionRevertedError ||
        cause instanceof RawContractError
    ) !== null
  );
}

/** A request's identity: its chain and exact transaction. */
export const requestKey = ({
  chainId,
  transaction,
}: TransactionRequest): string =>
  `${chainId}:${transaction.from}:${transaction.to}:${transaction.data}:${transaction.value}`;

/** Runs one call check (never throws). */
async function runCallCheck(
  client: NonNullable<ReturnType<typeof usePublicClient>>,
  transaction: TransactionRequest["transaction"]
): Promise<CallCheck> {
  try {
    await client.call({
      account: getAddress(transaction.from),
      to: getAddress(transaction.to),
      data: transaction.data,
      value: BigInt(transaction.value),
    });
    return { kind: "ok" };
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    return isRevert(error)
      ? { kind: "reverted", reason: shortMessage(error), raw }
      : { kind: "unavailable", raw };
  }
}

/**
 * The transaction run as a call at the latest block with the page's own
 * read client (not the wallet), before Send is offered. `round` runs it
 * again.
 */
export function useCallCheck(
  request: TransactionRequest,
  round: number
): CallCheck {
  const client = usePublicClient({ chainId: request.chainId });
  const { transaction } = request;
  const result = useCheckResult(
    requestKey(request),
    client?.uid ?? null,
    client ? () => runCallCheck(client, transaction) : null,
    round
  );
  if (!client) return { kind: "unavailable", raw: "" };
  return result ?? { kind: "checking" };
}

/** True once less than `MIN_SEND_TIME_MS` is left. */
export function useTooLate(expiresAt: number): boolean {
  const cutoff = expiresAt - MIN_SEND_TIME_MS;
  const [lateAtStart] = useState(() => Date.now() >= cutoff);
  const [timerFired, setTimerFired] = useState(false);
  useEffect(() => {
    const remaining = cutoff - Date.now();
    if (remaining <= 0) return undefined;
    const timer = setTimeout(() => setTimerFired(true), remaining);
    return () => clearTimeout(timer);
  }, [cutoff]);
  return lateAtStart || timerFired;
}

export function callCheckMessage(locale: Locale, check: CallCheck): string {
  switch (check.kind) {
    case "checking":
      return t(locale, "browserConnector.tx.check.checking");
    case "ok":
      return t(locale, "browserConnector.tx.check.ok");
    case "reverted":
      return t(locale, "browserConnector.tx.check.reverted", {
        reason: check.reason,
      });
    case "unavailable":
      return t(locale, "browserConnector.tx.check.unavailable");
  }
}
