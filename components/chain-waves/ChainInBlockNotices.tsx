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
    // The following loads only once waves writes go to the 6529 Network,
    // and its words with the first move to tell.
    void import("@/lib/chain-waves/inBlockWatch")
      .then(({ resumeInBlock, subscribeInBlock }) => {
        if (closed) {
          return;
        }
        stop = subscribeInBlock((record, previous) => {
          // Worded as at the move, whenever its words load.
          const { locale } = said.current;
          const nowMs = Date.now();
          void import("./inBlockNotice")
            .then(({ inBlockNotice }) =>
              inBlockNotice(locale, record, previous, nowMs)
            )
            .then((toast) => {
              if (toast !== null) {
                said.current.setToast(toast);
              }
            })
            // Words that fail to load (a deploy since the page loaded)
            // drop that notice, and nothing else.
            .catch(() => undefined);
        });
        resumeInBlock();
        // Loads the words now, while this deploy's files are surely there.
        void import("./inBlockNotice").catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, []);
  return null;
}
