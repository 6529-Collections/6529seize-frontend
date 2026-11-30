"use client";

import { useQuery } from "@tanstack/react-query";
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

/**
 * Reads the chain's rule version from the gateway's status. It decides who
 * pays fees and whether an identity can hold money, so it is read again
 * every minute, in the background too, and whenever the tab comes back.
 * A failed read counts as unknown even after an earlier success, so a page
 * never offers what the chain may now refuse.
 */
export function useChainRuleVersionQuery(enabled: boolean): number | null {
  const status = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "status"],
    queryFn: ({ signal }) => chainGateway.getStatus(signal),
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: "always",
  });
  const ruleVersion = status.data?.ruleVersion;
  return !status.isError && typeof ruleVersion === "number"
    ? ruleVersion
    : null;
}
