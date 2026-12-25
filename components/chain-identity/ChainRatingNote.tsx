"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { moneyRulesOf } from "@/lib/chain-identity/feePayer";
import { useChainRuleVersionQuery } from "./chainRuleVersion";
import ChainSigningWallet from "./ChainSigningWallet";

/** Who pays a rating's fee, by the chain's fee rules. */
const NOTE_COPY = {
  identity: "chainIdentity.rating.formNote",
  wallets: "chainIdentity.rating.formNoteWallets",
  unknown: "chainIdentity.rating.formNoteUnknown",
} as const;

/**
 * Under the REP and NIC forms once ratings are on the 6529 Network: who
 * signs, where the fee comes from (the form shows no fee step), and the
 * connected wallet.
 */
export default function ChainRatingNote() {
  const active = useChainIdentityActive();
  const locale = useBrowserLocale();
  const ruleVersion = useChainRuleVersionQuery(active);
  if (!active) {
    return null;
  }
  return (
    <>
      <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-iron-400">
        {t(locale, NOTE_COPY[moneyRulesOf(ruleVersion)])}
      </p>
      <ChainSigningWallet />
    </>
  );
}
