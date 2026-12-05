"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";

/**
 * Follows, on every page, the waves writes this browser sent that a block
 * took, until their blocks are final, and tells the sender when one moves
 * on: back to waiting when its block wasn't kept, in a block again, or
 * refused. Only the tab that saw a move tells it; every tab keeps the
 * viewer's own votes over 6529.io's lists until they have them. Inert
 * unless this build sends waves writes to the 6529 Network. Renders
 * nothing.
 */
export default function ChainInBlockNotices() {
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const said = useRef({ setToast, locale });
  said.current = { setToast, locale };
  useEffect(() => {
    if (!isChainWavesEnabled()) {
      return;
    }
    const stops: (() => void)[] = [];
    let closed = false;
    // The following, its words and the vote overlay load only once waves
    // writes go to the 6529 Network.
    void Promise.all([
      import("@/lib/chain-waves/inBlockWatch"),
      import("@/lib/chain-waves/voteOverlay"),
      import("./inBlockNotice"),
    ])
      .then(
        ([
          { resumeInBlock, subscribeInBlock },
          { startVoteOverlay },
          { inBlockNotice },
        ]) => {
          if (closed) {
            return;
          }
          stops.push(startVoteOverlay(queryClient));
          const stop = subscribeInBlock(
            (record, previous, local, wasRefused) => {
              if (!local) {
                return;
              }
              const toast = inBlockNotice(
                said.current.locale,
                record,
                previous,
                Date.now(),
                wasRefused
              );
              if (toast !== null) {
                said.current.setToast(toast);
              }
            }
          );
          stops.push(stop);
          resumeInBlock();
        }
      )
      .catch(() => undefined);
    return () => {
      closed = true;
      for (const stop of stops) {
        stop();
      }
    };
  }, [queryClient]);
  return null;
}
