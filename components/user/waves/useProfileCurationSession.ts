"use client";
import { useContext, useLayoutEffect, useRef } from "react";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { desktopWaveUnavailable } from "@/lib/chain-waves/waveCreateWriters";
import { DESKTOP_BROWSER_WALLET_CONNECTOR_ID } from "@/wagmiConfig/desktopBrowserWalletConnector";
import { CurationSetupIssue } from "./profileCurationNetwork";

export function useProfileCurationSession(profile: ApiIdentity, open: boolean) {
  const config = useContext(WagmiContext);
  const { connectedProfile, activeProfileProxy, fetchingProfile } = useAuth();
  const signer = useChainSigner();
  const session = useRef<(() => ReturnType<typeof signer>) | null>(null);
  useLayoutEffect(() => {
    if (
      !open ||
      !config ||
      !profile.id ||
      connectedProfile?.id !== profile.id ||
      activeProfileProxy ||
      fetchingProfile
    )
      return;
    session.current = () => signer(config);
    return () => {
      session.current = null;
    };
  }, [
    activeProfileProxy,
    config,
    connectedProfile?.id,
    fetchingProfile,
    open,
    profile.id,
    signer,
  ]);

  return () => {
    if (!config || !session.current) throw new CurationSetupIssue("changed");
    const wallet = session.current();
    const inDesktop =
      getAccount(config).connector?.id === DESKTOP_BROWSER_WALLET_CONNECTOR_ID;
    const assertCurrent = () => {
      if (session.current?.().toLowerCase() !== wallet.toLowerCase())
        throw new CurationSetupIssue("changed");
      if (desktopWaveUnavailable(inDesktop))
        throw new CurationSetupIssue("desktop");
    };
    assertCurrent();
    return { wallet, config, inDesktop, assertCurrent };
  };
}
