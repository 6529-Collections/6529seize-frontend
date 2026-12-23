import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { fetchChainRuleVersion } from "@/components/chain-identity/chainRuleVersion";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { editRefusalOf } from "@/lib/chain-waves/entryEdit";
import { resolveLatestEntry } from "@/lib/chain-waves/entryGateway";
import { EDIT_RESULT_SOON } from "@/lib/chain-waves/entryWriters";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { entryEditWords } from "./chainEntryEditWords";
import { editRefusalWords } from "./chainWavesErrorMessage";

/**
 * Where an edit of a drop's entry goes in a wave that moved to the 6529
 * Network: "chain" for a NATIVE entry the signed-in identity may edit now
 * (`editRefusalOf`), "imported" for an entry brought over from 6529.io,
 * which no edit can change. A native entry that can't be edited now throws
 * the chain's refusal, named, before anything is made or signed; a rule
 * version that couldn't be read says so instead. An edited
 * entry's drop keeps its first version's id, so the latest version is the
 * one checked.
 */
export async function chainEntryEditRoute(
  client: QueryClient,
  dropId: string,
  wallet: string,
  signal?: AbortSignal,
  locale: SupportedLocale = DEFAULT_LOCALE
): Promise<"chain" | "imported"> {
  const entry = await resolveLatestEntry(dropId, signal);
  if (entry.origin !== "native") {
    return "imported";
  }
  const [ruleVersion, decision, identity] = await Promise.all([
    fetchChainRuleVersion(client),
    wavesGateway.getDecision(entry.decisionId, signal),
    chainGateway.getIdentityByWallet(wallet as Hex, signal),
  ]);
  if (ruleVersion === null) {
    // A read that failed isn't the chain refusing edits: trying again can
    // help. Nothing is made or signed.
    throw new ChainOperationError(
      "rejected",
      entryEditWords(locale).networkUnread
    );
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
        : (editRefusalWords(refusal) ??
          t(DEFAULT_LOCALE, "chainIdentity.waves.refusal.edit.UNAVAILABLE"));
    throw new ChainOperationError("rejected", words, refusal);
  }
  return "chain";
}
