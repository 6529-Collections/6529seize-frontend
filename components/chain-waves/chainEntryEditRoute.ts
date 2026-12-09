import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { fetchChainRuleVersion } from "@/components/chain-identity/chainRuleVersion";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { editRefusalOf } from "@/lib/chain-waves/entryEdit";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { resolveEntry } from "@/lib/chain-waves/ids";

/**
 * Where an edit of a drop's entry goes in a wave that moved to the 6529
 * Network: "chain" for a NATIVE entry the signed-in identity may edit now
 * (`editRefusalOf`), "imported" for an entry brought over from 6529.io,
 * which no edit can change. A native entry that can't be edited now throws
 * the chain's refusal, named, before anything is made or signed.
 */
export async function chainEntryEditRoute(
  client: QueryClient,
  dropId: string,
  wallet: string,
  signal?: AbortSignal
): Promise<"chain" | "imported"> {
  const entry = await resolveEntry(dropId, signal);
  if (entry.origin !== "native") {
    return "imported";
  }
  const [ruleVersion, decision, identity] = await Promise.all([
    fetchChainRuleVersion(client),
    wavesGateway.getDecision(entry.decisionId, signal),
    chainGateway.getIdentityByWallet(wallet as Hex, signal),
  ]);
  const refusal = editRefusalOf({
    ruleVersion,
    viewer: identity?.principalId ?? null,
    entry,
    decision,
    nowMs: Date.now(),
  });
  if (refusal !== null) {
    throw new ChainOperationError(
      "rejected",
      "This entry can't be edited now.",
      refusal
    );
  }
  return "chain";
}
