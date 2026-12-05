"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  subscribeVoteStages,
  voteStageOf,
  type VoteStage,
} from "@/lib/chain-waves/heldWrites";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";

/**
 * Text a write shows as done once a block holds it, which says where the
 * write stands on hover and on keyboard focus; just the text with no
 * detail.
 */
export function ChainStageDetail({
  detail,
  children,
}: {
  readonly detail: string | null;
  readonly children: ReactNode;
}) {
  if (detail === null) {
    return <>{children}</>;
  }
  return (
    <CustomTooltip content={detail} placement="top">
      <span
        tabIndex={0}
        className="tw-cursor-help tw-rounded-sm tw-underline tw-decoration-dotted tw-underline-offset-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        {children}
      </span>
    </CustomTooltip>
  );
}

/**
 * The viewer's vote on drop `dropId`, as shown before 6529.io's lists have
 * it, with its stage on hover and focus: in a block, waiting for a block,
 * or final. Just the vote once the lists have it.
 */
export function ChainVoteStageDetail({
  dropId,
  children,
}: {
  readonly dropId: string;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  const stage = useSyncExternalStore<VoteStage | null>(
    subscribeVoteStages,
    () => voteStageOf(dropId),
    () => null
  );
  let detail: string | null = null;
  if (stage !== null) {
    const words = inBlockWords(locale);
    detail = {
      in_block: words.detailInBlock,
      waiting: words.waiting,
      final: words.detailFinal,
    }[stage];
  }
  return <ChainStageDetail detail={detail}>{children}</ChainStageDetail>;
}
