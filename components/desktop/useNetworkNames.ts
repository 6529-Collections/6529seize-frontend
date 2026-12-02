"use client";

import { useEffect, useState } from "react";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";
import {
  readDecisionWaveName,
  readEntryName,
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

const isWaveTarget = (network: NetworkSignature): boolean =>
  network.title === "RatingSet.waveRep" ||
  network.title === "RatingSet.waveRepNoCategory";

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
  return {
    identity,
    target: targetName,
    decisionWave,
    entry: entryName,
  };
}

/**
 * Looks up the names once per signature; nothing until they arrive, and
 * nothing at all when a lookup fails.
 */
export function useNetworkNames(network: NetworkSignature): NetworkNames {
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
      .catch(() => undefined);
    return () => controller.abort();
  }, [network]);
  // Names found for another signature are never shown for this one.
  return found !== null && found.network === network ? found.names : NONE;
}
