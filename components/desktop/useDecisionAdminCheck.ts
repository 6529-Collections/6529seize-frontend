"use client";

import { useEffect, useState } from "react";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";
import {
  readDecisionAdminCheck,
  type DecisionAdminCheck,
} from "@/lib/desktop/wallet-network/decisionAdmin";

/**
 * For a decision's pause, resume or archive: the page's check against the
 * decision on the 6529 Network (`readDecisionAdminCheck`), "checking" while
 * the reads run. The page offers to sign only on "ok"; every other state
 * says why it offers nothing, and `retry` asks again. With no such change
 * (`network` null or another change) it is "none" and reads nothing; such a
 * change without a principal or an expiry is "unavailable".
 */
export type DecisionAdminState =
  | "none"
  | "checking"
  | DecisionAdminCheck["kind"];

const UNAVAILABLE: DecisionAdminCheck = { kind: "unavailable" };

export function useDecisionAdminCheck(network: NetworkSignature | null): {
  readonly state: DecisionAdminState;
  readonly check: DecisionAdminCheck | null;
  readonly retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    readonly network: NetworkSignature;
    readonly attempt: number;
    readonly check: DecisionAdminCheck;
  } | null>(null);
  const decisionChange = (network?.decisionAdmin ?? null) !== null;
  const change =
    network?.decisionAdmin &&
    network.principal !== null &&
    network.expiresAtMs !== null
      ? network
      : null;
  useEffect(() => {
    const admin = change?.decisionAdmin ?? null;
    if (
      change === null ||
      admin === null ||
      change.principal === null ||
      change.expiresAtMs === null
    ) {
      return undefined;
    }
    const controller = new AbortController();
    readDecisionAdminCheck(
      admin,
      change.principal,
      change.expiresAtMs,
      Date.now(),
      controller.signal
    )
      .then((check) => {
        if (!controller.signal.aborted) {
          setResult({ network: change, attempt, check });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ network: change, attempt, check: UNAVAILABLE });
        }
      });
    return () => controller.abort();
  }, [change, attempt]);
  const retry = () => setAttempt((value) => value + 1);
  if (change === null) {
    // Fails closed: a decision change the page can't check offers nothing.
    return decisionChange
      ? { state: "unavailable", check: UNAVAILABLE, retry }
      : { state: "none", check: null, retry };
  }
  // An answer for another signature or attempt is never used.
  if (result?.network !== change || result.attempt !== attempt) {
    return { state: "checking", check: null, retry };
  }
  return { state: result.check.kind, check: result.check, retry };
}
