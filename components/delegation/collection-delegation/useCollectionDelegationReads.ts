"use client";

import { useMemo } from "react";
import { useReadContracts } from "wagmi";

import {
  getDelegationsFromSuccessfulData,
  type ContractReadResult,
} from "../CollectionDelegation.utils";
import type { DelegationCollection } from "../delegation-constants";
import { CONSOLIDATION_USE_CASE } from "../delegation-constants";
import {
  getActiveDelegationsReadParams,
  getConsolidationReadParams,
} from "./collection-delegation-helpers";

export interface ActiveConsolidation {
  wallet: string;
  status: "active" | "incomplete" | "unavailable";
}

function getConsolidationStatuses(
  wallets: readonly { readonly wallet: string }[],
  data: readonly ContractReadResult[]
) {
  return wallets.map((walletDelegation, index) => {
    const read = data[index];
    let status: ActiveConsolidation["status"] = "unavailable";

    if (read !== undefined && read.status !== "failure") {
      status = read.result ? "active" : "incomplete";
    }

    return {
      wallet: walletDelegation.wallet,
      status,
    };
  });
}

interface ReadOptions {
  readonly address: string | undefined;
  readonly isConnected: boolean;
  readonly collection: DelegationCollection;
  /** Poll cadence for the reads: `false` unless a write was just confirmed. */
  readonly refetchInterval: number | false;
}

function useDelegations(
  { address, collection, isConnected, refetchInterval }: ReadOptions,
  functionName:
    | "retrieveDelegationAddressesTokensIDsandExpiredDates"
    | "retrieveDelegatorsTokensIDsandExpiredDates"
) {
  const enabled = isConnected && !!address;
  const { data, isError, refetch } = useReadContracts({
    contracts: getActiveDelegationsReadParams(
      address,
      collection.contract,
      functionName
    ),
    query: { enabled, refetchInterval, refetchOnWindowFocus: true },
  });

  // An equal refetch can reuse the exact cached array. Never clear a second
  // copy of those rows while waiting for a data reference change.
  const snapshot = useMemo(() => {
    const rows = data && getDelegationsFromSuccessfulData(data);
    return {
      rows: rows ?? [],
      loaded: rows !== undefined,
      failed: data !== undefined && rows === undefined,
    };
  }, [data]);

  const consolidation = snapshot.rows[CONSOLIDATION_USE_CASE.index];
  const contracts = getConsolidationReadParams(
    address,
    collection.contract,
    consolidation
  );
  const { data: statuses } = useReadContracts({
    contracts,
    query: {
      enabled: enabled && contracts.length > 0,
      refetchInterval,
      refetchOnWindowFocus: true,
    },
  });

  return {
    ...snapshot,
    error: snapshot.failed || (!snapshot.loaded && Boolean(isError)),
    refetch,
    activeConsolidations:
      consolidation && statuses
        ? getConsolidationStatuses(consolidation.wallets, statuses)
        : [],
  };
}

export function useCollectionDelegationReads(options: ReadOptions) {
  const outgoing = useDelegations(
    options,
    "retrieveDelegationAddressesTokensIDsandExpiredDates"
  );
  const incoming = useDelegations(
    options,
    "retrieveDelegatorsTokensIDsandExpiredDates"
  );

  function refetchDelegations() {
    if (options.isConnected && options.address) {
      void outgoing.refetch();
      void incoming.refetch();
    }
  }

  return {
    outgoingDelegations: outgoing.rows,
    outgoingDelegationsLoaded: outgoing.loaded,
    outgoingDelegationsError: outgoing.error,
    retryOutgoingDelegations: outgoing.refetch,
    outgoingActiveConsolidations: outgoing.activeConsolidations,
    incomingDelegations: incoming.rows,
    incomingDelegationsLoaded: incoming.loaded,
    incomingDelegationsError: incoming.error,
    retryIncomingDelegations: incoming.refetch,
    incomingActiveConsolidations: incoming.activeConsolidations,
    refetchDelegations,
  };
}

export type CollectionDelegationReads = ReturnType<
  typeof useCollectionDelegationReads
>;
