"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import CustomTooltip from "@/components/utils/tooltip/CustomTooltip";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  subscribeVoteStages,
  voteStageOf,
  type VoteStageOf,
} from "@/lib/chain-waves/heldWrites";
import {
  isHeadInBlock,
  subscribeHeadInBlock,
} from "@/lib/chain-waves/headMarks";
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
  const locale = useBrowserLocale();
  const followed = useSyncExternalStore<VoteStageOf | null>(
    subscribeVoteStages,
    () => voteStageOf(dropId),
    () => null
  );
  const stage =
    followed !== null && followed.amount === amount ? followed.stage : null;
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

/**
 * "In a block, not final yet" while the drop's total from the chain's head
 * last rose in a block not final yet; null otherwise. For a total inside
 * hidden-from-assistive-tech markup, as its title.
 */
export function useHeadStageDetail(dropId: string): string | null {
  const locale = useBrowserLocale();
  const inBlock = useSyncExternalStore(
    subscribeHeadInBlock,
    () => isHeadInBlock(dropId),
    () => false
  );
  return inBlock ? inBlockWords(locale).detailInBlock : null;
}

/**
 * A drop's total from the chain's head, with "In a block, not final yet"
 * on hover and focus while its last rise is in a block not final yet; just
 * the total otherwise.
 */
export function ChainHeadStageDetail({
  dropId,
  children,
}: {
  readonly dropId: string;
  readonly children: ReactNode;
}) {
  return (
    <ChainStageDetail detail={useHeadStageDetail(dropId)}>
      {children}
    </ChainStageDetail>
  );
}
