import React from "react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import DropVoteProgressing from "@/components/drops/view/utils/DropVoteProgressing";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface MyStreamWaveMyVoteVotesProps {
  readonly drop: ExtendedDrop;
  readonly winningThreshold?: number | null | undefined;
}

const MyStreamWaveMyVoteVotes: React.FC<MyStreamWaveMyVoteVotesProps> = ({
  drop,
  winningThreshold,
}) => {
  const locale = useBrowserLocale();
  const voteClass = drop.rating >= 0 ? "tw-text-iron-100" : "tw-text-rose-400";
  const hasWinningThreshold =
    typeof winningThreshold === "number" && winningThreshold > 0;

  return (
    <div className="tw-flex tw-min-h-6 tw-items-center tw-gap-x-1.5 tw-text-[13px] tw-leading-5 [&_span]:!tw-text-[13px]">
      <span className="tw-text-iron-400">
        {t(locale, "waves.myVotes.total")}
      </span>
      <span
        data-wave-typography="preserve"
        className={`tw-font-semibold tw-tabular-nums tw-tracking-identity ${voteClass}`}
      >
        {formatInteger(locale, drop.rating)}
      </span>

      <div
        data-wave-typography="preserve"
        className="tw-font-semibold empty:tw-hidden"
      >
        <DropVoteProgressing
          current={drop.rating}
          projected={
            hasWinningThreshold ? drop.realtime_rating : drop.rating_prediction
          }
          projectedLabel={formatInteger(
            locale,
            hasWinningThreshold ? drop.realtime_rating : drop.rating_prediction
          )}
          tooltipLabel={
            hasWinningThreshold
              ? t(locale, "waves.myVotes.votesGivenNow")
              : t(locale, "waves.myVotes.projectedAtDecision")
          }
          subtle={true}
          visualVariant="memes"
          numberFont="sans"
          numberSize="sm"
          numberWeight="semibold"
        />
      </div>
    </div>
  );
};

export default MyStreamWaveMyVoteVotes;
