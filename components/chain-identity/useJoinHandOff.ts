"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { findChange, joinChangeId } from "@/lib/chain-identity/controlChanges";
import {
  chainGateway,
  type ChainIdentityControl,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import type { RelayOperation } from "@/lib/chain-identity/relay";

/** How often a hand-off waiting for a read at its block's height reads. */
const HAND_OFF_POLL_MS = 15_000;

/**
 * The joining wallet's card hands a join a block took to the page, which
 * shows where it stands from then. A join the identity control rule holds
 * stays on the card, which says the day it joins: the page's own status
 * would call it done. So the card hands it over only when a fresh control
 * read doesn't list it as waiting; with no read, it keeps it.
 * `readControl` reads the asking identity's control read again at the head.
 *
 * `keepHeight` keeps the height of the join's block from the join's own
 * in-block status, when this card sent it (signing, or Send again). With
 * that height, a read from below it, or one with no height, can't say
 * whether the join waits: the card keeps the join and reads again every 15
 * seconds until a read at or above it comes. The card holds the join only
 * for the height that status gave. It hands the join over as before when
 * the status has no height, or when the gateway serves no control read. It
 * also hands it over as before when a block that wasn't final refused the
 * join and a later block took it. When the join's first block wasn't kept
 * and a later block took it, the card still checks reads against the first
 * block's height. Neither of these two cases is worse than before.
 */
export function useJoinHandOff(
  op: RelayOperation,
  onIncluded: ((txId: Hex, final: boolean) => void) | undefined
) {
  const queryClient = useQueryClient();
  const [handedOff, setHandedOff] = useState(false);
  const readControl = async (): Promise<ChainIdentityControl | null> => {
    const fresh = await chainGateway.getIdentityControl(op.principal as Hex);
    queryClient.setQueryData(
      [QueryKey.CHAIN_IDENTITY, "control", op.principal],
      fresh
    );
    return fresh;
  };
  const joinHeight = useRef<number | null>(null);
  const keepHeight = (relayed: RelayOperation, status: ChainTxStatus) => {
    if (
      relayed.tx_id.toLowerCase() === op.tx_id.toLowerCase() &&
      status.height !== undefined
    ) {
      joinHeight.current = status.height;
    }
  };
  // A hand-off waiting for a read at or above that height: whether the
  // join's block was final.
  const [handOffWaits, setHandOffWaits] = useState<boolean | null>(null);
  const handOff = (final: boolean) => {
    if (!onIncluded) {
      return;
    }
    void readControl().then(
      (fresh) => {
        const height = joinHeight.current;
        const readHeight = fresh?.readHeight ?? null;
        if (
          fresh !== null &&
          height !== null &&
          (readHeight === null || readHeight < height)
        ) {
          setHandOffWaits(final);
          return;
        }
        setHandOffWaits(null);
        const waits =
          fresh?.decides === true &&
          findChange(fresh.pending, joinChangeId(op.tx_id)) !== null;
        if (!waits) {
          setHandedOff(true);
          onIncluded(op.tx_id, final);
        }
      },
      () => undefined
    );
  };
  const handOffRef = useRef(handOff);
  useEffect(() => {
    handOffRef.current = handOff;
  });
  useEffect(() => {
    if (handOffWaits === null) {
      return;
    }
    const timer = setInterval(
      () => handOffRef.current(handOffWaits),
      HAND_OFF_POLL_MS
    );
    return () => clearInterval(timer);
  }, [handOffWaits]);
  return { handedOff, setHandedOff, readControl, handOff, keepHeight } as const;
}
