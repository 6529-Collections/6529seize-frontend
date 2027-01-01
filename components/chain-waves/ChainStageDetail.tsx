"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  subscribeVoteStages,
  voteStageOf,
  type VoteStageOf,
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
 * The viewer's vote of `amount` on drop `dropId`, with its stage on hover
 * and focus: in a block, waiting for a block, or final. Just the vote once
 * the lists have it, or when the vote shown isn't the one followed (a list
 * the overlay doesn't keep, such as the wave chat's).
 */
export function ChainVoteStageDetail({
  dropId,
  amount,
  children,
}: {
  readonly dropId: string;
  readonly amount: number;
  readonly children: ReactNode;
}) {
  const detail = useChainVoteStageDetail(dropId, amount);
  return <ChainStageDetail detail={detail}>{children}</ChainStageDetail>;
}

export function useChainVoteStageDetail(dropId: string, amount: number) {
  const locale = useBrowserLocale();
  const followed = useSyncExternalStore<VoteStageOf | null>(
    subscribeVoteStages,
    () => voteStageOf(dropId),
    () => null
  );
  const stage =
    followed !== null && followed.amount === amount ? followed.stage : null;
  if (stage === null) return null;
  const words = inBlockWords(locale);
  return {
    in_block: words.detailInBlock,
    waiting: words.waiting,
    final: words.detailFinal,
  }[stage];
}
