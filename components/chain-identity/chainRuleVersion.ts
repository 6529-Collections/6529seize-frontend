"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { chainGateway } from "@/lib/chain-identity/gateway";

/**
 * The 6529 Network's rule version as the page last read it, or null while
 * it is unknown (still loading, or the read failed).
 */
export const ChainRuleVersionContext = createContext<number | null>(null);

export const useChainRuleVersion = (): number | null =>
  useContext(ChainRuleVersionContext);

const CHAIN_STATUS_KEY = [QueryKey.CHAIN_IDENTITY, "status"] as const;

const statusQuery = {
  queryKey: CHAIN_STATUS_KEY,
  queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
    chainGateway.getStatus(signal),
  staleTime: 30_000,
  // The next read comes within a minute anyway; a failed one counts as
  // unknown at once rather than after a run of retries.
  retry: false,
} as const;

const ruleVersionOf = (
  status: { readonly ruleVersion?: number | null } | undefined
): number | null =>
  typeof status?.ruleVersion === "number" ? status.ruleVersion : null;

/**
 * Reads the chain's rule version from the gateway's status. It decides who
 * pays fees and whether an identity can hold money, so it is read again
 * every minute, in the background too, and whenever the tab comes back.
 * A failed read counts as unknown even after an earlier success, so a page
 * never offers what the chain may now refuse.
 */
export function useChainRuleVersionQuery(enabled: boolean): number | null {
  const status = useQuery({
    ...statusQuery,
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: "always",
  });
  return status.isError ? null : ruleVersionOf(status.data);
}

/**
 * Whether the gateway says it is catching up: `ready` false in the status
 * it answers with 503 (getReadiness), its head behind the chain or no
 * blocks. Read every minute and when the tab comes back, so the page says
 * so within a minute either way. After a failed read it says nothing.
 */
export function useChainCatchingUp(enabled: boolean): boolean {
  const readiness = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "readiness"] as const,
    queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
      chainGateway.getReadiness(signal),
    staleTime: 30_000,
    retry: false,
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: "always",
  });
  return !readiness.isError && readiness.data?.ready === false;
}

/** The rule version for one write: read now unless just read; null if not. */
export async function fetchChainRuleVersion(
  queryClient: QueryClient
): Promise<number | null> {
  try {
    return ruleVersionOf(await queryClient.fetchQuery(statusQuery));
  } catch {
    return null;
  }
}
