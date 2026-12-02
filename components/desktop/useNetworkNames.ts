"use client";

import { useEffect, useState } from "react";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";
import {
  readDecisionWaveName,
  readEntryName,
  readFeeCurrency,
  readIdentityName,
  readWaveName,
  type NetworkEntryName,
} from "@/lib/desktop/wallet-network/names";

/** Names for the ids a signature names, from 6529 Network data. */
export interface NetworkNames {
  readonly identity: string | null;
  /** The rated identity (or wave, for wave REP). */
  readonly target: string | null;
  readonly decisionWave: string | null;
  readonly entry: NetworkEntryName | null;
}

const NONE: NetworkNames = {
  identity: null,
  target: null,
  decisionWave: null,
  entry: null,
};

/** Whether the rating's target is a wave (wave REP) rather than an identity. */
export const isWaveTarget = (network: NetworkSignature): boolean =>
  network.title === "RatingSet.waveRep" ||
  network.title === "RatingSet.waveRepNoCategory";

/** Whether the signature names any id the page can look a name up for. */
export const hasNameableIds = (network: NetworkSignature): boolean =>
  network.principal !== null ||
  ["target", "decision", "entry"].some((key) => key in network.summary);

async function readNames(
  network: NetworkSignature,
  signal: AbortSignal
): Promise<NetworkNames> {
  const { summary } = network;
  const target = summary["target"];
  const decision = summary["decision"];
  const entry = summary["entry"];
  const readTarget = (): Promise<string | null> => {
    if (target === undefined) return Promise.resolve(null);
    return isWaveTarget(network)
      ? readWaveName(target, signal)
      : readIdentityName(target as `0x${string}`, signal);
  };
  const [identity, targetName, decisionWave, entryName] = await Promise.all([
    network.principal === null
      ? Promise.resolve(null)
      : readIdentityName(network.principal, signal),
    readTarget(),
    decision === undefined
      ? Promise.resolve(null)
      : readDecisionWaveName(decision, signal),
    entry === undefined ? Promise.resolve(null) : readEntryName(entry, signal),
  ]);
  return { identity, target: targetName, decisionWave, entry: entryName };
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
 * Whether the 6529 Network still charges fees in $fake6529, the token the
 * page names: "same", "other" (a different currency: the fees shown would be
 * mislabelled, so nothing is offered to sign), or "unknown" while the lookup
 * runs or when it fails (the chain refuses a change it cannot pay for).
 */
export function useNetworkFeeCurrency(
  enabled: boolean
): "same" | "other" | "unknown" {
  const [currency, setCurrency] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    readFeeCurrency(controller.signal)
      .then((asset) => {
        if (!controller.signal.aborted) setCurrency(asset);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [enabled]);
  if (!enabled || currency === null) return "unknown";
  return currency === NETWORK_FEE_ASSET ? "same" : "other";
}
