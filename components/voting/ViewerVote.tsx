"use client";

import { ChainVoteStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { formatVoteNumber } from "@/components/waves/utils/formatVoteNumber";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t, tRich } from "@/i18n/messages";
import clsx from "clsx";
import type { ReactNode } from "react";

export function CompactVote({ drop }: { readonly drop: ApiDrop }) {
  const locale = useBrowserLocale();
  const { amount, credit } = getViewerVote(drop);
  return (
    <>
      <span
        data-wave-typography="preserve"
        data-compact-vote
        className="tw-min-w-0 tw-whitespace-normal tw-text-balance tw-font-sans tw-font-semibold tw-tabular-nums tw-leading-[15px] max-[350px]:tw-text-xs max-[350px]:tw-tracking-tight"
      >
        {tRich<ReactNode>(locale, "waves.voteInsights.voteByName", {
          name: t(locale, "waves.leaderboard.grid.you"),
          vote: (
            <bdi key="vote" className="tw-whitespace-nowrap">
              {formatVoteNumber(locale, amount)}
            </bdi>
          ),
          unit: credit,
        })}
      </span>
      <span className="tw-sr-only">{t(locale, "waves.myVotes.editVote")}</span>
    </>
  );
}

export function getViewerVote(drop: ApiDrop) {
  const credit = drop.wave.voting_credit_type;
  const amount = drop.context_profile_context?.rating ?? 0;
  return {
    amount,
    hasVote: Number.isFinite(amount) && amount !== 0,
    credit: Object.hasOwn(WAVE_VOTING_LABELS, credit)
      ? WAVE_VOTING_LABELS[credit]
      : credit,
  };
}

export function SavedVote({
  drop,
  className,
}: {
  readonly drop: ApiDrop;
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  const { amount, credit, hasVote } = getViewerVote(drop);
  if (!hasVote) return null;
  const number = <bdi>{formatVoteNumber(locale, amount)}</bdi>;
  return (
    <span
      data-wave-typography="preserve"
      className={clsx(
        "tw-[overflow-wrap:anywhere] tw-block tw-min-w-0 tw-max-w-full tw-font-sans tw-text-xs tw-font-normal tw-text-iron-400",
        className
      )}
    >
      <span>{t(locale, "waves.myVotes.yourVotesLabel")}</span>{" "}
      <span className="tw-inline-block tw-max-w-full">
        {tRich<ReactNode>(locale, "waves.myVotes.savedAmount", {
          value: (
            <span
              key="value"
              className={clsx(
                "tw-font-semibold tw-tabular-nums",
                amount < 0 ? "tw-text-rose-400" : "tw-text-iron-100"
              )}
            >
              <ChainVoteStageDetail dropId={drop.id} amount={amount}>
                {number}
              </ChainVoteStageDetail>
            </span>
          ),
          credit,
        })}
      </span>
    </span>
  );
}

export function VoteEditorLabel({ drop }: { readonly drop: ApiDrop }) {
  const locale = useBrowserLocale();
  return t(
    locale,
    getViewerVote(drop).hasVote
      ? "waves.myVotes.editVote"
      : "waves.myVotes.vote"
  );
}
