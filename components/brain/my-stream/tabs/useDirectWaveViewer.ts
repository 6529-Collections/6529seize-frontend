"use client";

import { useAuth } from "@/components/auth/Auth";
import { SeizeConnectContext } from "@/components/auth/seizeConnectContextValue";
import { useContext } from "react";
import { isAddress } from "viem";

// Keep the same direct-viewer boundary for the header and device settings.
export function useDirectWaveViewer() {
  const auth = useAuth();
  const wallet = useContext(SeizeConnectContext);
  const address = wallet?.address?.toLowerCase();
  const profileId = auth.connectedProfile?.id;
  return address &&
    isAddress(address) &&
    wallet?.hasValidWalletAuth &&
    !wallet.isSigningOutAll &&
    profileId &&
    auth.isAuthenticated === true &&
    auth.isDirectProfileSession === true &&
    auth.activeProfileProxy === null &&
    !auth.fetchingProfile
    ? { address, profileId }
    : null;
}
