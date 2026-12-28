import React from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { waveCountKey } from "@/components/waves/utils/waveCountKey";
import { formatInteger } from "@/i18n/format";
import { getMessageLocale, t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import { WaveWinnersDrop } from "./WaveWinnersDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import { publicEnv } from "@/config/env";
import { getRenderableWaveDecisionWinners } from "@/helpers/waves/wave-decision.helpers";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import type { DropContentPresentation } from "@/components/waves/drops/dropContentPresentation";
import ContentModerationDropGate from "@/components/content-moderation/ContentModerationDropGate";

interface WaveWinnersDropsProps {
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly winners: ApiWaveDecisionWinner[];
  readonly isLoading?: boolean | undefined;
  readonly isApprovalWave?: boolean | undefined;
  readonly emptyMessage?: string | undefined;
  readonly contentPresentation?: DropContentPresentation | undefined;
  readonly outcomesVisible?: boolean | undefined;
}

export const WaveWinnersDrops: React.FC<WaveWinnersDropsProps> = ({
  wave,
  onDropClick,
  winners,
  isLoading = false,
  isApprovalWave = false,
  emptyMessage,
  contentPresentation = "default",
  outcomesVisible = true,
}) => {
  const locale = useBrowserLocale();
  const renderableWinners = getRenderableWaveDecisionWinners(winners);
  const invalidWinnerCount = winners.length - renderableWinners.length;
  const shouldShowInvalidWinnerWarning =
    invalidWinnerCount > 0 && publicEnv.NODE_ENV !== "production";
  if (isLoading) {
    return (
      <output className="tw-block tw-h-0.5 tw-w-full tw-overflow-hidden tw-bg-iron-800">
        <span className="tw-sr-only">
          {t(locale, "waves.resultsPanel.winners.loading")}
        </span>
        <span className="tw-block tw-h-full tw-w-full tw-animate-loading-bar tw-bg-indigo-400 motion-reduce:tw-animate-none" />
      </output>
    );
  }

  const warning = shouldShowInvalidWinnerWarning ? (
    <HiddenWinnersWarning count={invalidWinnerCount} />
  ) : null;

  if (!renderableWinners.length) {
    if (warning) return warning;

    if (emptyMessage) {
      return (
        <div className="tw-flex tw-items-center tw-justify-center tw-px-4 tw-py-16">
          <div className="tw-flex tw-max-w-xs tw-flex-col tw-items-center tw-gap-4 tw-text-center">
            <CheckCircleIcon
              aria-hidden="true"
              className="tw-size-10 tw-text-iron-500"
            />
            <p className="tw-[overflow-wrap:anywhere] tw-mb-0 tw-text-base tw-font-medium tw-text-iron-300">
              {emptyMessage}
            </p>
          </div>
        </div>
      );
    }

    return <></>;
  }

  return (
    <div className="tw-space-y-3">
      {warning}
      {renderableWinners.map((winner) => (
        <ContentModerationDropGate
          key={winner.drop.id}
          drop={winner.drop}
          compact
        >
          <WaveWinnersDrop
            winner={winner}
            wave={wave}
            onDropClick={onDropClick}
            isApprovalWave={isApprovalWave}
            contentPresentation={contentPresentation}
            outcomesVisible={outcomesVisible}
          />
        </ContentModerationDropGate>
      ))}
    </div>
  );
};

function HiddenWinnersWarning({ count }: { readonly count: number }) {
  const locale = useBrowserLocale();
  const key = waveCountKey(locale, "waveResultsPanel.hiddenWinners", count);
  return (
    <p
      lang={getMessageLocale(locale, key)}
      className="tw-rounded-md tw-border tw-border-amber-500/40 tw-bg-amber-500/10 tw-px-3 tw-py-2 tw-text-xs tw-text-amber-200"
    >
      {t(locale, key, { count: formatInteger(locale, count) })}
    </p>
  );
}
