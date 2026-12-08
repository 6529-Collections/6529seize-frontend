"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { findChange, joinChangeId } from "@/lib/chain-identity/controlChanges";
import {
  chainGateway,
  type ChainIdentityControl,
} from "@/lib/chain-identity/gateway";
import type { RelayOperation } from "@/lib/chain-identity/relay";

/**
 * The joining wallet's card hands a join a block took to the page, which
 * shows where it stands from then. A join the identity control rule holds
 * stays on the card, which says the day it joins: the page's own status
 * would call it done. So the card hands it over only when a fresh control
 * read doesn't list it as waiting; with no read, it keeps it.
 * `readControl` reads the asking identity's control read again at the head.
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
  const handOff = (final: boolean) => {
    if (!onIncluded) {
      return;
    }
    void readControl().then(
      (fresh) => {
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
  return { handedOff, setHandedOff, readControl, handOff } as const;
}
