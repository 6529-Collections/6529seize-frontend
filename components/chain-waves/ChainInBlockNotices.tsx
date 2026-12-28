"use client";

import { CHAIN_RATING_ALLOWANCE_KEY } from "@/components/chain-identity/useChainRatingAllowance";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import type { InBlockPhase, InBlockRecord } from "@/lib/chain-waves/inBlock";

/**
 * Follows, on every page, the waves writes and identity changes this
 * browser sent that a block took, until their blocks are final, and tells the sender when one moves
 * on: back to waiting when its block wasn't kept, in a block again, or
 * refused. Only the tab that saw a move tells it, and only for the
 * viewer's own writes (the connected wallet's, none while acting as a
 * proxy); every tab keeps the viewer's own votes over 6529.io's lists
 * until they have them. Inert unless this build sends waves writes or
 * identity changes to the 6529 Network. Renders nothing.
 */
export default function ChainInBlockNotices() {
  const { setToast } = useAuth();
  const viewer = useChainViewer();
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const said = useRef({ setToast, locale, viewer });
  useEffect(() => {
    said.current = { setToast, locale, viewer };
  }, [setToast, locale, viewer]);
  useEffect(() => {
    // No viewer, no votes to keep: the overlay doesn't load.
    if (!isChainWavesEnabled() || viewer === null) {
      return;
    }
    let stop: (() => void) | undefined;
    let closed = false;
    // The vote overlay loads only once waves writes go to the 6529
    // Network, and starts again for another viewer.
    void import("@/lib/chain-waves/voteOverlay")
      .then(({ startVoteOverlay }) => {
        if (!closed) {
          stop = startVoteOverlay(queryClient, viewer);
        }
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, [queryClient, viewer]);
  useEffect(() => {
    // Identity changes and REP and NIC ratings are followed too, so their
    // moves are told once the page that sent them is gone.
    if (!isChainWavesEnabled() && !isChainIdentityEnabled()) {
      return;
    }
    let stop: (() => void) | undefined;
    let closed = false;
    // Tells one move this tab saw, worded with the locale and time of the
    // move, whenever its words load. Words that fail to load (a deploy since
    // the page loaded) drop that notice, and nothing else.
    const tell = async (
      record: InBlockRecord,
      previous: InBlockPhase,
      wasRefused: boolean,
      moveLocale: SupportedLocale,
      nowMs: number
    ): Promise<void> => {
      try {
        const { inBlockNotice } = await import("./inBlockNotice");
        const toast = inBlockNotice(
          moveLocale,
          record,
          previous,
          nowMs,
          wasRefused
        );
        if (toast !== null) {
          said.current.setToast(toast);
        }
      } catch {
        // That notice is dropped.
      }
    };
    // The following loads only once waves writes go to the 6529 Network,
    // and its words with the first move to tell.
    const follow = async (): Promise<void> => {
      const { resumeInBlock, subscribeInBlock } =
        await import("@/lib/chain-waves/inBlockWatch");
      if (closed) {
        return;
      }
      stop = subscribeInBlock((record, previous, local, wasRefused) => {
        if (record.scope?.startsWith("rating:")) {
          void queryClient.invalidateQueries({
            queryKey: CHAIN_RATING_ALLOWANCE_KEY,
          });
        }
        // Another identity's write, signed in this browser before a
        // switch, isn't the viewer's to hear about.
        if (
          local &&
          record.wallet !== null &&
          record.wallet === said.current.viewer
        ) {
          void tell(
            record,
            previous,
            wasRefused,
            said.current.locale,
            Date.now()
          );
        }
      });
      resumeInBlock();
      // Loads the words now, while this deploy's files are surely there.
      await import("./inBlockNotice");
    };
    follow().catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, [queryClient]);
  return null;
}
