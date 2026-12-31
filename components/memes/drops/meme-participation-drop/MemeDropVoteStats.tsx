import { SavedVote } from "@/components/voting/ViewerVote";
import type { ReactNode } from "react";
import { tRich, t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-drop-controls";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { Tooltip } from "react-tooltip";
import Link from "next/link";
import { formatVoteNumber } from "@/components/waves/utils/formatVoteNumber";
import DropVoteProgressing from "@/components/drops/view/utils/DropVoteProgressing";
import ParticipationDropVoteDetailsTrigger from "@/components/waves/drops/participation/ratings/ParticipationDropVoteDetailsTrigger";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";

interface MemeDropVoteStatsProps {
  readonly drop: ExtendedDrop;
  readonly voteAction?: ReactNode;
}

export default function MemeDropVoteStats({
  drop,
  voteAction,
}: MemeDropVoteStatsProps) {
  const locale = useBrowserLocale();

  const current = drop.rating;
  const projected = drop.rating_prediction;
  const votingCreditType = WAVE_VOTING_LABELS[drop.wave.voting_credit_type];
  const isPositive = (current ?? 0) >= 0;
  const firstThreeVoters = drop.top_raters.slice(0, 3);

  const hasAction = Boolean(voteAction);
  const voters = (
    <ParticipationDropVoteDetailsTrigger
      drop={drop}
      visualVariant="memes"
      expandTouchTarget={hasAction}
    />
  );
  const summary = (
    <div
      className={
        hasAction
          ? "tw-col-span-2 tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2 @[600px]:tw-col-span-1"
          : "tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2"
      }
    >
      <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-gap-x-1">
        <span
          className={`tw-text-body tw-font-semibold tw-tabular-nums tw-leading-5 tw-tracking-identity ${
            isPositive ? "tw-text-iron-100" : "tw-text-rose-400"
          }`}
        >
          {formatVoteNumber(locale, current)}
        </span>

        <div className="tw-flex tw-items-baseline tw-gap-1">
          <DropVoteProgressing
            current={current}
            projected={projected}
            numberFont="sans"
            numberSize="body"
            numberWeight="semibold"
            visualVariant="memes"
          />
          <span
            data-wave-vote-total
            className="tw-whitespace-nowrap tw-text-label tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-ordinal tw-text-iron-500"
          >
            {tRich<ReactNode>(locale, "waveDropControls.wavePostTotalValue", {
              value: votingCreditType,
            })}
          </span>
        </div>
      </div>

      {!hasAction && <SavedVote drop={drop} />}

      <div className="tw-ml-auto tw-flex tw-items-center tw-gap-2">
        <div className="tw-flex tw-items-center -tw-space-x-2">
          {firstThreeVoters.map((voter) => (
            <div key={voter.profile.handle}>
              <Link
                href={`/${voter.profile.handle}`}
                onClick={(e) => e.stopPropagation()}
                data-tooltip-id={`vote-stats-${voter.profile.handle}`}
              >
                {voter.profile.pfp ? (
                  <img
                    className="tw-h-6 tw-w-6 tw-rounded-md tw-border-2 tw-border-solid tw-border-[#111] tw-bg-iron-800 tw-object-contain"
                    src={getScaledImageUri(
                      voter.profile.pfp,
                      ImageScale.W_AUTO_H_50
                    )}
                    alt={t(locale, "waveDropControls.recentVoterLabel")}
                  />
                ) : (
                  <div className="tw-h-6 tw-w-6 tw-rounded-md tw-border-2 tw-border-solid tw-border-[#111] tw-bg-iron-800" />
                )}
              </Link>
              <Tooltip
                id={`vote-stats-${voter.profile.handle}`}
                place="top"
                style={{
                  backgroundColor: "#1F2937",
                  color: "white",
                  padding: "4px 8px",
                }}
              >
                <span className="tw-text-xs">{`${
                  voter.profile.handle
                } - ${formatVoteNumber(locale, voter.rating)}`}</span>
              </Tooltip>
            </div>
          ))}
        </div>
        {!hasAction && voters}
      </div>
    </div>
  );

  if (!hasAction) return summary;

  return (
    <div className="tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-items-center tw-gap-2 @[600px]:tw-grid-cols-[minmax(0,1fr)_auto_auto] @[600px]:tw-gap-x-4">
      {summary}
      <div className="tw-flex">{voters}</div>
      <div className="tw-flex tw-min-w-0 tw-justify-end">{voteAction}</div>
    </div>
  );
}
