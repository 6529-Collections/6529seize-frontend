"use client";

import { isSignedMessagesEnabled } from "@/lib/device-signing/feature";
import { getWalletAddress } from "@/services/auth/auth.utils";
import { useCallback, useEffect } from "react";

/**
 * Warms this browser's device key and grant on mount and whenever the tab
 * becomes visible again, so a write signs quickly. Returns a handler for
 * composer focus. Repeated calls are throttled; it does nothing while signed
 * messages are off. The warming code loads on first use, not with the page,
 * and only for a signed-in browser: visitors have no key to warm.
 */
export function useDeviceSigningPrewarm(): () => void {
  const prewarm = useCallback(() => {
    if (isSignedMessagesEnabled() && getWalletAddress()) {
      void import("@/lib/device-signing/prewarm")
        .then(({ prewarmDeviceSigning }) => prewarmDeviceSigning())
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!isSignedMessagesEnabled()) {
      return;
    }
    prewarm();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        prewarm();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [prewarm]);

  return prewarm;
}
