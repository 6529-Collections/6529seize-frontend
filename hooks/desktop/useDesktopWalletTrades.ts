"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  desktopTradeActions,
  subscribeDesktopTrades,
} from "@/lib/desktop/wallet-market/trades";

const NONE: readonly string[] = [];

/**
 * The trades this 6529 Desktop sends to the browser wallet. With `enabled`
 * (a browser-wallet identity in 6529 Desktop) it reads them, if the
 * forwarding precheck has not already, loading the market table lazily.
 */
export function useDesktopWalletTrades(enabled: boolean): readonly string[] {
  const actions = useSyncExternalStore(
    subscribeDesktopTrades,
    desktopTradeActions,
    () => NONE
  );
  useEffect(() => {
    if (!enabled) return;
    import("@/lib/desktop/wallet-market/capability")
      .then((module) => module.loadDesktopTrades())
      .catch(() => undefined);
  }, [enabled]);
  return actions;
}
