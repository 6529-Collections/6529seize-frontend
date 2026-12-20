import type { ReactNode as UiTextNode } from "react";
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
}

export default function MemeDropVoteStats({ drop }: MemeDropVoteStatsProps) {
  const locale = useBrowserLocale();

  const current = drop.rating;
  const projected = drop.rating_prediction;
  const votingCreditType = WAVE_VOTING_LABELS[drop.wave.voting_credit_type];
  const userContext = drop.context_profile_context;
  const isPositive = (current ?? 0) >= 0;
  const firstThreeVoters = drop.top_raters.slice(0, 3);

  // Check if user has voted
  const hasUserVoted =
    userContext?.rating !== undefined && userContext?.rating !== 0;
  const userVote = userContext?.rating ?? 0;
  const isUserVoteNegative = userVote < 0;

  return (
    <div className="tw-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
      <div className="tw-flex tw-items-baseline tw-gap-x-1">
        <span
          className={`tw-text-body tw-font-semibold tw-tabular-nums tw-leading-5 tw-tracking-identity ${
            isPositive ? "tw-text-iron-100" : "tw-text-rose-400"
          }`}
        >
          {formatVoteNumber(locale, current ?? 0)}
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
            {tRich<UiTextNode>(locale, "waveDropControls.wavePostTotalValue", {
              value: votingCreditType,
            })}
          </span>
        </div>
      </div>

      {/* User's vote */}
      {hasUserVoted && (
        <div className="tw-flex tw-items-center tw-gap-x-1.5">
          <div className="tw-flex tw-items-baseline tw-gap-x-1">
            <span className="tw-text-sm tw-font-normal tw-text-iron-400">
              {t(locale, "waveDropControls.yourVoteLabel")}
            </span>
            <span
              className={`tw-text-sm tw-font-semibold ${
                isUserVoteNegative ? "tw-text-rose-500" : "tw-text-emerald-500"
              }`}
            >
              {isUserVoteNegative && "-"}
              {formatVoteNumber(locale, Math.abs(userVote))}{" "}
              <span className="tw-font-normal tw-text-iron-400">
                {votingCreditType}
              </span>
            </span>
          </div>
        </div>
      )}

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
        <ParticipationDropVoteDetailsTrigger
          drop={drop}
          visualVariant="memes"
        />
      </div>
    </div>
  );
}
