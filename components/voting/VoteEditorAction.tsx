"use client";

import { ChainVoteStageDetail } from "@/components/chain-waves/ChainStageDetail";
import Button from "@/components/utils/button/Button";
import { COMPACT_ACTION_TOUCH_TARGET_CLASS } from "@/components/utils/button/compactActionButtonStyles";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-thread";
import { t, tRich } from "@/i18n/messages";
import clsx from "clsx";
import type { ReactNode } from "react";

export interface ViewerVote {
  readonly amount: number;
  readonly credit: string;
  readonly dropId?: string | undefined;
}

export function getViewerVote(drop: ApiDrop) {
  const credit = drop.wave.voting_credit_type;
  return {
    amount: drop.context_profile_context?.rating ?? 0,
    credit: Object.hasOwn(WAVE_VOTING_LABELS, credit)
      ? WAVE_VOTING_LABELS[credit]
      : credit,
    dropId: drop.id,
  };
}

export function hasSavedVote({ amount }: ViewerVote): boolean {
  return Number.isFinite(amount) && amount !== 0;
}

export function SavedVote({
  vote,
  final = false,
  amountOnly = false,
}: {
  readonly vote: ViewerVote;
  readonly final?: boolean;
  readonly amountOnly?: boolean;
}) {
  const locale = useBrowserLocale();
  if (!hasSavedVote(vote)) return null;
  const { amount, credit, dropId } = vote;
  const number = (
    <bdi>{formatNumber(locale, amount, { maximumFractionDigits: 20 })}</bdi>
  );
  return (
    <span className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-text-iron-300">
      {!amountOnly && (
        <span className="tw-block">
          {final
            ? t(locale, "waves.myVotes.yourVotesLabel")
            : t(locale, "competitions.voteValue")}
        </span>
      )}
      {tRich<ReactNode>(locale, "waves.myVotes.savedAmount", {
        value: (
          <span
            key="value"
            className={clsx(
              "tw-font-semibold tw-tabular-nums",
              amount < 0 ? "tw-text-rose-400" : "tw-text-emerald-400"
            )}
          >
            {!amountOnly && dropId ? (
              <ChainVoteStageDetail dropId={dropId} amount={amount}>
                {number}
              </ChainVoteStageDetail>
            ) : (
              number
            )}
          </span>
        ),
        credit,
      })}
    </span>
  );
}

export function VoteEditorLabel({ vote }: { readonly vote: ViewerVote }) {
  const locale = useBrowserLocale();
  return t(
    locale,
    hasSavedVote(vote) ? "waves.myVotes.editVote" : "waves.myVotes.vote"
  );
}

export type VoteButtonVariant =
  | "action"
  | "leaderboardVote"
  | "galleryVote"
  | "summaryVote";

interface VoteEditorActionProps {
  readonly vote: ViewerVote;
  readonly onClick: () => void;
  readonly variant?: VoteButtonVariant | "primary";
  readonly className?: string | undefined;
  readonly disabledReason?: string | null | undefined;
  readonly children?: ReactNode;
}

// Opening an editor must never submit a vote. VoteActionButton handles submission.
export function VoteEditorAction({
  vote,
  onClick,
  variant = "leaderboardVote",
  className,
  disabledReason,
  children,
}: VoteEditorActionProps) {
  const editing = hasSavedVote(vote);
  const detail = variant === "primary";
  const summary = variant === "summaryVote";
  const standalone = variant === "galleryVote" || summary;
  const cardSize = summary ? "sm" : null;
  const compactAmount =
    variant === "galleryVote" && Math.abs(vote.amount) >= 1_000;
  const action = (
    <Button
      type="button"
      variant={standalone ? "leaderboardVote" : variant}
      size={detail ? "md" : cardSize}
      disabled={Boolean(disabledReason)}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={clsx(
        "tw-min-w-0",
        detail && editing ? "tw-max-w-[60%]" : "tw-max-w-full",
        detail && "tw-ms-auto",
        summary && COMPACT_ACTION_TOUCH_TARGET_CLASS,
        !detail &&
          !summary && [
            "tw-min-h-9 tw-py-1.5 tw-text-xs touch-only:tw-min-h-11",
            compactAmount ? "tw-px-1.5 @[10rem]/vote-slot:tw-px-3" : "tw-px-3",
          ],
        className
      )}
    >
      <span
        className={clsx(
          standalone
            ? "tw-min-w-0 tw-truncate"
            : "tw-[overflow-wrap:anywhere] tw-whitespace-normal",
          compactAmount &&
            "tw-text-xs tw-tracking-tight @[10rem]/vote-slot:tw-text-sm @[10rem]/vote-slot:tw-tracking-normal",
          !compactAmount &&
            (standalone || variant === "leaderboardVote") &&
            "tw-text-sm"
        )}
      >
        {children ?? <VoteEditorLabel vote={vote} />}
      </span>
      {disabledReason && <span className="tw-sr-only">{disabledReason}</span>}
    </Button>
  );
  const button = disabledReason ? (
    <span className="tw-inline-flex tw-max-w-full" title={disabledReason}>
      {action}
    </span>
  ) : (
    action
  );
  if (!editing || standalone || variant === "action") return button;
  return (
    <span
      className={clsx(
        "tw-flex tw-min-w-0 tw-max-w-full tw-items-center tw-gap-2",
        detail
          ? "tw-grow tw-text-sm"
          : "tw-flex-wrap tw-justify-between tw-text-xs max-md:tw-w-full"
      )}
    >
      <SavedVote vote={vote} />
      {button}
    </span>
  );
}
