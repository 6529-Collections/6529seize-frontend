"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";

/**
 * Follows, on every page, the waves writes this browser sent that a block
 * took, until their blocks are final, and tells the sender when one moves
 * on: back to waiting when its block wasn't kept, in a block again, or
 * refused. Inert unless this build sends waves writes to the 6529 Network.
 * Renders nothing.
 */
export default function ChainInBlockNotices() {
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const said = useRef({ setToast, locale });
  said.current = { setToast, locale };
  useEffect(() => {
    if (!isChainWavesEnabled()) {
      return;
    }
    let stop: (() => void) | null = null;
    let closed = false;
    // The following and its words load only once waves writes go to the
    // 6529 Network.
    void Promise.all([
      import("@/lib/chain-waves/inBlockWatch"),
      import("./inBlockNotice"),
    ])
      .then(([{ resumeInBlock, subscribeInBlock }, { inBlockNotice }]) => {
        if (closed) {
          return;
        }
        stop = subscribeInBlock((record, previous) => {
          void inBlockNotice(
            said.current.locale,
            record,
            previous,
            Date.now()
          ).then((toast) => {
            if (toast !== null) {
              said.current.setToast(toast);
            }
          });
        });
        resumeInBlock();
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, []);
  return null;
}
