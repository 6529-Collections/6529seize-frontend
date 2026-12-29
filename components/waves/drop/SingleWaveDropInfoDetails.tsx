import React from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import DropVoteDistribution from "./DropVoteDistribution";
import { SingleWaveDropLogs } from "./SingleWaveDropLogs";
import { SingleWaveDropTechnicalDetails } from "./SingleWaveDropTechnicalDetails";
import { SingleWaveDropVoters } from "./SingleWaveDropVoters";
import type { DropVoteSummaryState } from "./useDropVoteSummary";

interface SingleWaveDropInfoDetailsProps {
  readonly drop: ExtendedDrop | undefined;
  readonly voteSummary: DropVoteSummaryState;
  readonly emphasizeControls?: boolean | undefined;
}

export const SingleWaveDropInfoDetails: React.FC<
  SingleWaveDropInfoDetailsProps
> = ({ drop, voteSummary, emphasizeControls = false }) => {
  const locale = useBrowserLocale();
  const comparison = drop?.competition_context?.personalVote;
  return (
    <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/10 tw-overflow-hidden tw-rounded-lg tw-ring-1 tw-ring-white/10">
      {comparison && (
        <p
          role="status"
          className="tw-m-0 tw-bg-iron-950 tw-px-4 tw-py-3 tw-text-sm tw-tabular-nums tw-text-iron-200"
        >
          {t(locale, "competitions.completedVote", {
            value: formatInteger(locale, comparison.completed),
            finalized: formatInteger(locale, comparison.finalized),
          })}
        </p>
      )}
      {drop && (
        <SingleWaveDropVoters
          drop={drop}
          emphasizeControls={emphasizeControls}
          summary={
            <DropVoteDistribution drop={drop} voteSummary={voteSummary} />
          }
        />
      )}
      {drop && (
        <SingleWaveDropLogs drop={drop} emphasizeControls={emphasizeControls} />
      )}
      {drop && (
        <SingleWaveDropTechnicalDetails
          drop={drop}
          emphasizeControls={emphasizeControls}
        />
      )}
    </div>
  );
};
