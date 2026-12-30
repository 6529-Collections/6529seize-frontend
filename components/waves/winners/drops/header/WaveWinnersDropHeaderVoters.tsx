import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import ParticipationDropVoteDetailsTrigger from "@/components/waves/drops/participation/ratings/ParticipationDropVoteDetailsTrigger";
import { formatVoteNumber } from "@/components/waves/utils/formatVoteNumber";
import WaveWinnersDropHeaderVoter from "./WaveWinnersDropHeaderVoter";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface WaveWinnersDropHeaderVotersProps {
  readonly winner: ApiWaveDecisionWinner;
  readonly tight?: boolean | undefined;
}

export default function WaveWinnersDropHeaderVoters({
  winner,
  tight = false,
}: WaveWinnersDropHeaderVotersProps) {
  const locale = useBrowserLocale();
  const userVote = winner.drop.context_profile_context?.rating ?? 0;
  const hasUserVoted = userVote !== 0;
  const isNegativeVote = userVote < 0;
  const userVoteClass = isNegativeVote ? "tw-text-rose-400" : "tw-text-iron-50";
  const hasTopRaters = winner.drop.top_raters.length > 0;

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
      <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2 tw-whitespace-nowrap tw-text-sm tw-leading-5">
        {hasTopRaters && (
          <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-1">
            {winner.drop.top_raters.map((voter, index) => (
              <WaveWinnersDropHeaderVoter
                voter={voter}
                winner={winner}
                index={index}
                key={voter.profile.id}
              />
            ))}
          </div>
        )}
        <ParticipationDropVoteDetailsTrigger
          drop={winner.drop}
          density={tight ? "tight" : undefined}
        />
      </div>

      {hasUserVoted && (
        <div className="tw-flex tw-items-center tw-gap-1.5 tw-text-sm tw-leading-5">
          <span className="tw-whitespace-nowrap">
            <span className="tw-font-normal tw-text-iron-400">
              {t(locale, "waves.myVotes.yourVotes")}:{" "}
            </span>
            <span className={`tw-font-medium ${userVoteClass}`}>
              {formatVoteNumber(locale, userVote)}{" "}
              {WAVE_VOTING_LABELS[winner.drop.wave.voting_credit_type]}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
