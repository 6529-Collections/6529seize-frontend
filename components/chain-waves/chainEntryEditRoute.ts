import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { fetchChainRuleVersion } from "@/components/chain-identity/chainRuleVersion";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { editRefusalOf } from "@/lib/chain-waves/entryEdit";
import { resolveLatestEntry } from "@/lib/chain-waves/entryGateway";
import {
  assertOpenedOn,
  EDIT_RESULT_SOON,
} from "@/lib/chain-waves/entryWriters";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { EDIT_WORDS } from "./chainEntryEditWords";
import { editRefusalWords } from "./chainWavesErrorMessage";

/**
 * Where an edit of a drop's entry goes in a wave that moved to the 6529
 * Network: "chain" for a NATIVE entry the signed-in identity may edit now
 * (`editRefusalOf`), "imported" for an entry brought over from 6529.io,
 * which no edit can change. A native entry that can't be edited now throws
 * the chain's refusal, named, before anything is made or signed; a rule
 * version that couldn't be read says so instead. An edited
 * entry's drop keeps its first version's id, so the latest version is the
 * one checked. Given `openedOn`, the version the form was filled from, a
 * later version throws the chain's STALE_VERSION before any other read.
 */
export async function chainEntryEditRoute(
  client: QueryClient,
  dropId: string,
  wallet: string,
  openedOn: Hex | null = null,
  signal?: AbortSignal
): Promise<"chain" | "imported"> {
  const entry = await resolveLatestEntry(dropId, signal);
  if (entry.origin !== "native") {
    return "imported";
  }
  if (openedOn !== null) {
    assertOpenedOn(entry, openedOn);
  }
  const [ruleVersion, decision, identity] = await Promise.all([
    fetchChainRuleVersion(client),
    wavesGateway.getDecision(entry.decisionId, signal),
    chainGateway.getIdentityByWallet(wallet as Hex, signal),
  ]);
  if (ruleVersion === null) {
    // A read that failed isn't the chain refusing edits: trying again can
    // help. Nothing is made or signed.
    throw new ChainOperationError("rejected", EDIT_WORDS.networkUnread);
  }
  const refusal = editRefusalOf({
    ruleVersion,
    viewer: identity?.principalId ?? null,
    entry,
    decision,
    nowMs: Date.now(),
  });
  if (refusal !== null) {
    // Refused before anything is made or signed, in its own words. Near
    // its result time a decision isn't counting yet: it is about to.
    const words =
      refusal === "RESULT_PENDING" && decision?.due !== true
        ? EDIT_RESULT_SOON
        : (editRefusalWords(refusal) ?? "This entry can't be edited now.");
    throw new ChainOperationError("rejected", words, refusal);
  }
  return "chain";
}
