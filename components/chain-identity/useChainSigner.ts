"use client";

import { useCallback } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";

/**
 * The wallet that signs a write on the 6529 Network, read when the write
 * starts: the wallet's current account, once `checkChainSigner` finds it is
 * one of the signed-in identity's wallets and no proxy is active. Otherwise
 * it throws, before any draft, browser key or wallet prompt.
 */
export function useChainSigner(): (config: Config) => Hex {
  const locale = useBrowserLocale();
  const { connectedProfile, fetchingProfile, activeProfileProxy } = useAuth();
  return useCallback(
    (config: Config) =>
      checkChainSigner(locale, {
        wallet: getAccount(config).address,
        identity: connectedProfile ?? null,
        loadingIdentity: fetchingProfile === true,
        actingAsProxy: Boolean(activeProfileProxy),
      }),
    [activeProfileProxy, connectedProfile, fetchingProfile, locale]
  );
}
