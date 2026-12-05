"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import type { InBlockPhase, InBlockRecord } from "@/lib/chain-waves/inBlock";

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
  useEffect(() => {
    said.current = { setToast, locale };
  }, [setToast, locale]);
  useEffect(() => {
    if (!isChainWavesEnabled()) {
      return;
    }
    let stop: (() => void) | null = null;
    let closed = false;
    // Tells one move, worded with the locale and time of the move, whenever
    // its words load. Words that fail to load (a deploy since the page
    // loaded) drop that notice, and nothing else.
    const tell = async (
      record: InBlockRecord,
      previous: InBlockPhase,
      moveLocale: SupportedLocale,
      nowMs: number
    ): Promise<void> => {
      try {
        const { inBlockNotice } = await import("./inBlockNotice");
        const toast = await inBlockNotice(moveLocale, record, previous, nowMs);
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
      stop = subscribeInBlock((record, previous) => {
        void tell(record, previous, said.current.locale, Date.now());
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
