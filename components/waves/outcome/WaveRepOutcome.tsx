"use client";

import type { FC } from "react";
import { SparklesIcon } from "@heroicons/react/24/outline";
import type { ApiWaveOutcome } from "@/generated/models/ApiWaveOutcome";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/user-collected-stats";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import type { WaveOutcomeDistributionState } from "@/types/waves.types";
import { WaveOutcomeAccordion } from "./WaveOutcomeAccordion";

interface WaveRepOutcomeProps {
  readonly outcome: ApiWaveOutcome;
  readonly distribution: WaveOutcomeDistributionState;
}

export const WaveRepOutcome: FC<WaveRepOutcomeProps> = ({
  outcome,
  distribution,
}) => {
  const locale = useBrowserLocale();
  return (
    <WaveOutcomeAccordion
      title={t(locale, "user.statsRow.labels.rep")}
      icon={
        <SparklesIcon className="tw-size-4 tw-text-[#C3B5D9]" aria-hidden />
      }
      iconClassName="tw-border-[#C3B5D9]/20 tw-bg-[#C3B5D9]/[0.05]"
      itemKeyPrefix="wave-rep-outcome"
      distribution={distribution}
      renderItem={(item) =>
        t(locale, "waveResultsPanel.repAmount", {
          amount: formatInteger(locale, item.amount ?? 0),
        })
      }
      pool={{ amount: outcome.amount ?? 0, className: "tw-text-[#C3B5D9]" }}
      metadata={
        outcome.rep_category
          ? {
              label: t(locale, "waves.create.review.category"),
              value: outcome.rep_category,
            }
          : undefined
      }
    />
  );
};
