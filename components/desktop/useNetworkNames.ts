"use client";

import { useEffect, useState } from "react";
import {
  sameChatReview,
  type ChatChange,
} from "@/lib/desktop/wallet-network/adminChat";
import type { Hex } from "viem";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";
import type { NetworkWavePolicy } from "@/lib/desktop/wallet-network/checkValues";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";
import {
  cancelEndsInTime,
  readDecisionName,
  readEntryName,
  readFeeCurrency,
  readIdentityName,
  readWalletIdentity,
  readWaitingChange,
  readWaveName,
  readWavePolicyChange,
  type NetworkDecisionName,
  type NetworkEntryName,
  type NetworkWaitingChange,
  type WavePolicyCheck,
  type WaveSettingChange,
} from "@/lib/desktop/wallet-network/names";

/** Names for the ids a signature names, from 6529 Network data. */
export interface NetworkNames {
  readonly identity: string | null;
  /** The rated identity (or wave, for wave REP). */
  readonly target: string | null;
  readonly decision: NetworkDecisionName | null;
  readonly entry: NetworkEntryName | null;
  /** The identity a transfer credits. */
  readonly recipient: string | null;
  /** The wave whose settings a change replaces. */
  readonly wave: string | null;
}

const NONE: NetworkNames = {
  identity: null,
  target: null,
  decision: null,
  entry: null,
  recipient: null,
  wave: null,
};

/** Whether the rating's target is a wave (wave REP) rather than an identity. */
export const isWaveTarget = (network: NetworkSignature): boolean =>
  network.title === "RatingSet.waveRep" ||
  network.title === "RatingSet.waveRepNoCategory" ||
  network.title === "PtdhRate.waveRep" ||
  network.title === "PtdhRate.waveRepNoCategory";

/** Whether the signature names any id the page can look a name up for. */
export const hasNameableIds = (network: NetworkSignature): boolean =>
  network.principal !== null ||
  network.recipient !== null ||
  ["target", "decision", "entry", "wave", "change"].some(
    (key) => key in network.summary
  );

async function readNames(
  network: NetworkSignature,
  signal: AbortSignal
): Promise<NetworkNames> {
  const { summary } = network;
  const target = summary["target"];
  const decision = summary["decision"];
  const entry = summary["entry"];
  const wave = summary["wave"];
  const readTarget = (): Promise<string | null> => {
    if (target === undefined) return Promise.resolve(null);
    return isWaveTarget(network)
      ? readWaveName(target, signal)
      : readIdentityName(target as `0x${string}`, signal);
  };
  const [identity, targetName, decisionName, entryName, recipient, waveName] =
    await Promise.all([
      network.principal === null
        ? Promise.resolve(null)
        : readIdentityName(network.principal, signal),
      readTarget(),
      decision === undefined
        ? Promise.resolve(null)
        : readDecisionName(decision, signal),
      entry === undefined
        ? Promise.resolve(null)
        : readEntryName(entry, signal),
      network.recipient === null
        ? Promise.resolve(null)
        : readIdentityName(network.recipient, signal),
      wave === undefined ? Promise.resolve(null) : readWaveName(wave, signal),
    ]);
  return {
    identity,
    target: targetName,
    decision: decisionName,
    entry: entryName,
    recipient,
    wave: waveName,
  };
}

/**
 * Looks up the names once per signature. `settled` is false while the
 * lookups run (the page keeps the box's place meanwhile); a failed lookup
 * is no name.
 */
export function useNetworkNames(network: NetworkSignature): {
  readonly names: NetworkNames;
  readonly settled: boolean;
} {
  const [found, setFound] = useState<{
    readonly network: NetworkSignature;
    readonly names: NetworkNames;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    readNames(network, controller.signal)
      .then((names) => {
        if (!controller.signal.aborted) setFound({ network, names });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFound({ network, names: NONE });
      });
    return () => controller.abort();
  }, [network]);
  // Names found for another signature are never shown for this one.
  return found !== null && found.network === network
    ? { names: found.names, settled: true }
    : { names: NONE, settled: false };
}

/**
 * Whether a transfer's recipient is the identity the signing wallet belongs
 * to, from 6529 Network data: "checking" while the lookup runs, "same",
 * "other" (another identity, or none) or "unavailable" (no answer). The
 * page offers to sign a transfer only on "same"; `retry` asks again. With
 * no transfer (`recipient` null) it is "same" and reads nothing.
 */
export type RecipientState = "checking" | "same" | "other" | "unavailable";

export function useTransferRecipient(
  wallet: string | null,
  recipient: string | null
): { readonly state: RecipientState; readonly retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    readonly key: string;
    readonly identity: string | null;
  } | null>(null);
  const key =
    wallet === null || recipient === null
      ? null
      : `${attempt}:${wallet.toLowerCase()}:${recipient.toLowerCase()}`;
  useEffect(() => {
    if (key === null || wallet === null) return undefined;
    const controller = new AbortController();
    readWalletIdentity(wallet, controller.signal)
      .then((identity) => {
        if (!controller.signal.aborted) setResult({ key, identity });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, identity: null });
      });
    return () => controller.abort();
  }, [key, wallet]);
  const retry = () => setAttempt((value) => value + 1);
  if (key === null || recipient === null) return { state: "same", retry };
  // An answer for another wallet, recipient or attempt is never used.
  if (result?.key !== key) return { state: "checking", retry };
  if (result.identity === null) return { state: "unavailable", retry };
  return {
    state: result.identity === recipient.toLowerCase() ? "same" : "other",
    retry,
  };
}

/**
 * Whether the 6529 Network charges fees in $fake6529, the token the page
 * names: "checking" while the lookup runs, "same", "other" (another token:
 * the fees shown would be mislabelled) or "unavailable" (no answer). The page
 * offers to sign only on "same"; `retry` asks again.
 */
export type FeeCurrencyState = "checking" | "same" | "other" | "unavailable";

export function useNetworkFeeCurrency(enabled: boolean): {
  readonly state: FeeCurrencyState;
  readonly retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    readonly attempt: number;
    readonly currency: string | null;
  } | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    readFeeCurrency(controller.signal)
      .then((currency) => {
        if (!controller.signal.aborted) setResult({ attempt, currency });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ attempt, currency: null });
      });
    return () => controller.abort();
  }, [enabled, attempt]);
  const retry = () => setAttempt((value) => value + 1);
  if (result?.attempt !== attempt) return { state: "checking", retry };
  if (result.currency === null) return { state: "unavailable", retry };
  return {
    state: result.currency === NETWORK_FEE_ASSET ? "same" : "other",
    retry,
  };
}

/**
 * For a wave settings change: what it does to the wave, from 6529 Network
 * data (`readWavePolicyChange`), "checking" while the reads run. The page
 * offers to sign only on "changes", which lists them; `retry` asks again.
 * With no settings change (`wave` null) it is "none" and reads nothing.
 */
export type WavePolicyState = "none" | "checking" | WavePolicyCheck["kind"];

export function useWavePolicyCheck(
  network: NetworkSignature | null,
  address?: string
): {
  readonly recheckChat?: (previous?: ChatChange) => Promise<ChatChange | null>;
  readonly state: WavePolicyState;
  readonly changes: readonly WaveSettingChange[];
  readonly retry: () => void;
} {
  const wave = network?.wave ?? null;
  const principal = network?.principal ?? null;
  const maxFee = network?.maxFee ?? null;
  const wallet = address?.toLowerCase();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    readonly wave: NetworkWavePolicy;
    readonly attempt: number;
    readonly principal: Hex | null;
    readonly maxFee: bigint | null;
    readonly wallet: string | undefined;
    readonly check: WavePolicyCheck;
    readonly signal: AbortSignal;
  } | null>(null);
  useEffect(() => {
    if (wave === null) return undefined;
    const controller = new AbortController();
    const actor =
      wallet && principal && maxFee !== null
        ? { wallet, principal, maxFee }
        : undefined;
    const finish = (check: WavePolicyCheck) => {
      if (!controller.signal.aborted)
        setResult({
          wave,
          attempt,
          principal,
          maxFee,
          wallet,
          check,
          signal: controller.signal,
        });
    };
    readWavePolicyChange(wave, controller.signal, actor)
      .then(finish)
      .catch(() => finish({ kind: "unavailable" }));
    return () => controller.abort();
  }, [wave, attempt, principal, maxFee, wallet]);
  const retry = () => setAttempt((value) => value + 1);
  if (wave === null) return { state: "none", changes: [], retry };
  if (
    result?.wave !== wave ||
    result.attempt !== attempt ||
    result.principal !== principal ||
    result.maxFee !== maxFee ||
    result.wallet !== wallet
  ) {
    return { state: "checking", changes: [], retry };
  }
  const changes = result.check.kind === "changes" ? result.check.changes : [];
  const first = changes[0];
  if (first?.field !== "postGroup")
    return { state: result.check.kind, changes, retry };
  const recheckChat = async (previous: ChatChange = first) => {
    if (!wallet || !principal || maxFee === null || result.signal.aborted)
      return null;
    const latest = await readWavePolicyChange(wave, result.signal, {
      wallet,
      principal,
      maxFee,
    }).catch(() => null);
    if (
      result.signal.aborted ||
      latest?.kind !== "changes" ||
      latest.changes.length !== 1
    )
      return null;
    const change = latest.changes[0];
    return change?.field === "postGroup" && sameChatReview(previous, change)
      ? change
      : null;
  };
  return { state: "changes", changes, retry, recheckChat };
}

/** The waiting change a cancel names; null when it names no identity or change. */
function readCancelledChange(
  cancel: NetworkSignature,
  signal: AbortSignal
): Promise<NetworkWaitingChange | "notWaiting" | null> {
  const changeId = cancel.summary["change"];
  return cancel.principal === null || changeId === undefined
    ? Promise.resolve(null)
    : readWaitingChange(cancel.principal, changeId as Hex, signal);
}

/**
 * For a cancel: the waiting change it names, from the identity's control
 * read (`readWaitingChange`), "checking" while the read runs. "waiting":
 * the change waits and the cancel ends in time (`cancelEndsInTime`), the
 * one state the page offers to sign; "late": the change waits but the
 * cancel stays valid too close to when it applies; "notWaiting": no such
 * change waits (it applied, didn't apply or was cancelled); "unavailable":
 * no answer. In the last three a block could refuse the cancel and still
 * charge its fee, or the page can't tell. `retry` asks again. With no
 * cancel (`network` null or naming no change) it is "none" and reads
 * nothing.
 */
export type WaitingChangeState =
  | "none"
  | "checking"
  | "waiting"
  | "late"
  | "notWaiting"
  | "unavailable";

export function useWaitingChangeCheck(network: NetworkSignature | null): {
  readonly state: WaitingChangeState;
  readonly change: NetworkWaitingChange | null;
  readonly retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    readonly network: NetworkSignature;
    readonly attempt: number;
    readonly change: NetworkWaitingChange | "notWaiting" | null;
  } | null>(null);
  const changeId = network?.summary["change"];
  const cancel = network !== null && changeId !== undefined ? network : null;
  useEffect(() => {
    if (cancel === null) return undefined;
    const controller = new AbortController();
    readCancelledChange(cancel, controller.signal)
      .then((change) => {
        if (!controller.signal.aborted) {
          setResult({ network: cancel, attempt, change });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ network: cancel, attempt, change: null });
        }
      });
    return () => controller.abort();
  }, [cancel, attempt]);
  const retry = () => setAttempt((value) => value + 1);
  if (cancel === null) return { state: "none", change: null, retry };
  // An answer for another signature or attempt is never used.
  if (result?.network !== cancel || result.attempt !== attempt) {
    return { state: "checking", change: null, retry };
  }
  const { change } = result;
  if (change === null) return { state: "unavailable", change: null, retry };
  if (change === "notWaiting") {
    return { state: "notWaiting", change: null, retry };
  }
  return {
    state: cancelEndsInTime(change, cancel.expiresAtMs) ? "waiting" : "late",
    change,
    retry,
  };
}
