"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import type { InBlockPhase, InBlockRecord } from "@/lib/chain-waves/inBlock";

/**
 * Follows, on every page, the waves writes this browser sent that a block
 * took, until their blocks are final, and tells the sender when one moves
 * on: back to waiting when its block wasn't kept, in a block again, or
 * refused. Only the tab that saw a move tells it; every tab keeps the
 * viewer's own votes (the connected wallet's, none while acting as a
 * proxy) over 6529.io's lists until they have them. Inert unless this
 * build sends waves writes to the 6529 Network. Renders nothing.
 */
export default function ChainInBlockNotices() {
  const { setToast, activeProfileProxy } = useAuth();
  const { address } = useSeizeConnectContext();
  const viewer = activeProfileProxy || !address ? null : address.toLowerCase();
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const said = useRef({ setToast, locale });
  useEffect(() => {
    said.current = { setToast, locale };
  }, [setToast, locale]);
  useEffect(() => {
    if (!isChainWavesEnabled()) {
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
    if (!isChainWavesEnabled()) {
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
        if (local) {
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
  }, []);
  return null;
}
