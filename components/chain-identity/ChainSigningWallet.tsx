"use client";

import { useAuth } from "@/components/auth/Auth";
import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";
import { shortWallet } from "@/lib/chain-identity/signers";

/** Why saving would be refused now, in the words saving would use, or null. */
function signerWarning(
  locale: SupportedLocale,
  scope: Parameters<typeof checkChainSigner>[1]
): string | null {
  try {
    checkChainSigner(locale, scope);
    return null;
  } catch (error) {
    if (error instanceof ChainOperationError) {
      return error.message;
    }
    throw error;
  }
}

/**
 * In the REP and NIC forms: the connected wallet, and a warning before
 * anything is filled in when it can't sign for the active profile. It runs
 * the check a save runs (`useChainSigner`), so the two can't disagree.
 */
export default function ChainSigningWallet() {
  const locale = useBrowserLocale();
  const { wallet, isPending } = useConnectedWallet();
  const { connectedProfile, fetchingProfile, activeProfileProxy } = useAuth();
  const isSettled = !isPending && fetchingProfile !== true;
  const warning = isSettled
    ? signerWarning(locale, {
        wallet,
        identity: connectedProfile ?? null,
        loadingIdentity: false,
        actingAsProxy: Boolean(activeProfileProxy),
      })
    : null;
  return (
    <>
      {wallet && (
        <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-iron-300">
          {t(locale, "chainIdentity.rating.connectedWallet", {
            wallet: shortWallet(wallet),
          })}
        </p>
      )}
      <output className="tw-block">
        {warning && (
          <p className="tw-mb-0 tw-mt-2 tw-break-words tw-text-xs tw-leading-5 tw-text-amber-300">
            {warning}
          </p>
        )}
      </output>
    </>
  );
}
