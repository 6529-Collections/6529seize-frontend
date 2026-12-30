import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import { formatVoteNumber } from "@/components/waves/utils/formatVoteNumber";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface WaveWinnersDropHeaderTotalVotesProps {
  readonly winner: ApiWaveDecisionWinner;
  readonly tight?: boolean | undefined;
}

export default function WaveWinnersDropHeaderTotalVotes({
  winner,
  tight = false,
}: WaveWinnersDropHeaderTotalVotesProps) {
  const locale = useBrowserLocale();
  const voteStyle =
    winner.drop.rating < 0 ? "tw-text-rose-400" : "tw-text-iron-50";

  return (
    <div
      className={`tw-flex tw-items-center tw-text-sm tw-leading-5 ${
        tight ? "tw-gap-x-1.5" : "tw-gap-x-2"
      }`}
    >
      <span className={`tw-font-medium ${voteStyle}`}>
        {formatVoteNumber(locale, winner.drop.rating)}
      </span>
      <span className="tw-whitespace-nowrap tw-font-normal tw-text-iron-400">
        {WAVE_VOTING_LABELS[winner.drop.wave.voting_credit_type]}{" "}
        {t(locale, "waves.myVotes.total")}
      </span>
    </div>
  );
}
