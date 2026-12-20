import { isAuthSessionForProfile } from "@/components/auth/auth-session-scope";
import { isSignedMessagesEnabled } from "@/lib/device-signing/feature";
import { isOwnProfileSession } from "@/lib/device-signing/own-profile-session";
import {
  AUTH_TOKEN_CHANGED_EVENT,
  WALLET_ACCOUNTS_UPDATED_EVENT,
  getConnectedWalletAccounts,
  getWalletAddress,
  isAuthJwtUsable,
} from "@/services/auth/auth.utils";
import type { PublicIdentity } from "./public-scope";

// React can still show the previous profile while a session is changing.
export function isPublicPostingSession(viewer: PublicIdentity) {
  return isSignedMessagesEnabled() && isDirectPeerSession(viewer);
}

export function isDirectPeerSession(viewer: PublicIdentity) {
  if (getWalletAddress()?.toLowerCase() !== viewer.address) return false;
  const account = getConnectedWalletAccounts().find(
    (a) => a.address.toLowerCase() === viewer.address
  );
  return (
    account?.profileId === viewer.profileId &&
    isAuthJwtUsable(account.jwt) &&
    isOwnProfileSession(viewer.address, viewer.profileId) &&
    isAuthSessionForProfile({ ...viewer, proxyProfileId: null })
  );
}

export function subscribePeerAccount(notify: () => void) {
  const events = [
    AUTH_TOKEN_CHANGED_EVENT,
    WALLET_ACCOUNTS_UPDATED_EVENT,
    "storage",
    "focus",
    "pageshow",
  ];
  let current: (() => void) | null = notify;
  const update = () => current?.();
  function stop() {
    if (!current) return;
    // Disable callbacks before releasing any listener, even during setup.
    current = null;
    for (const event of events) {
      try {
        window.removeEventListener(event, update);
      } catch {
        // The remaining events still need to be detached.
      }
    }
    try {
      document.removeEventListener("visibilitychange", update);
    } catch {
      // A discarded document can no longer notify this subscriber.
    }
  }
  try {
    for (const event of events) window.addEventListener(event, update);
    document.addEventListener("visibilitychange", update);
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}
