"use client";

import { Children, type ReactNode } from "react";
import { useAuth } from "@/components/auth/Auth";
import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { tRich } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";
import { shortWallet } from "@/lib/chain-identity/signers";

/** Why saving would be refused now, in the words saving would use, or null. */
function signerWarning(
  locale: SupportedLocale,
  scope: Parameters<typeof checkChainSigner>[1]
): ReactNode {
  try {
    checkChainSigner(locale, scope);
    return null;
  } catch (error) {
    if (error instanceof ChainOperationError) {
      if (error.resultName === "OTHER_IDENTITY_WALLET") {
        return Children.toArray(
          tRich(locale, "chainIdentity.error.OTHER_IDENTITY_WALLET", {
            wallet: <bdi dir="ltr">{error.values["wallet"]}</bdi>,
            handle: <bdi dir="auto">{error.values["handle"]}</bdi>,
          })
        );
      }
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
          {tRich(locale, "chainIdentity.rating.connectedWallet", {
            wallet: (
              <bdi key="wallet" dir="ltr">
                {shortWallet(wallet)}
              </bdi>
            ),
          })}
        </p>
      )}
      <output className="tw-block">
        {warning !== null && (
          <span className="tw-mt-2 tw-block tw-break-words tw-text-xs tw-leading-5 tw-text-amber-300">
            {warning}
          </span>
        )}
      </output>
    </>
  );
}
