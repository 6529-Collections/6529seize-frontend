"use client";

import type { FC } from "react";
import { IdentificationIcon } from "@heroicons/react/24/outline";
import type { ApiWaveOutcome } from "@/generated/models/ApiWaveOutcome";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/user-collected-stats";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import type { WaveOutcomeDistributionState } from "@/types/waves.types";
import { WaveOutcomeAccordion } from "./WaveOutcomeAccordion";

interface WaveNICOutcomeProps {
  readonly outcome: ApiWaveOutcome;
  readonly distribution: WaveOutcomeDistributionState;
}

export const WaveNICOutcome: FC<WaveNICOutcomeProps> = ({
  outcome,
  distribution,
}) => {
  const locale = useBrowserLocale();
  return (
    <WaveOutcomeAccordion
      title={t(locale, "user.statsRow.labels.nic")}
      icon={
        <IdentificationIcon
          className="tw-size-4 tw-text-[#A4C2DB]"
          aria-hidden
        />
      }
      iconClassName="tw-border-[#A4C2DB]/20 tw-bg-[#A4C2DB]/[0.05]"
      itemKeyPrefix="wave-nic-outcome"
      distribution={distribution}
      renderItem={(item) =>
        t(locale, "waveResultsPanel.nicAmount", {
          amount: formatInteger(locale, item.amount ?? 0),
        })
      }
      pool={{ amount: outcome.amount ?? 0, className: "tw-text-[#A4C2DB]" }}
    />
  );
};
