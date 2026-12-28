"use client";

import "@/i18n/namespaces/wave-discovery-score";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { ChartBarIcon } from "@heroicons/react/24/outline";

export function DiscoverScoresToggle({
  scores,
  onToggle,
}: {
  readonly scores: boolean;
  readonly onToggle: () => void;
}) {
  const locale = useBrowserLocale();
  return (
    <button
      type="button"
      aria-pressed={scores}
      onClick={onToggle}
      className="tw-flex tw-min-h-11 tw-items-center tw-gap-1.5 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-1 tw-text-xs tw-font-medium tw-text-iron-400 aria-pressed:tw-text-primary-300 aria-pressed:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
    >
      <ChartBarIcon className="tw-size-4" aria-hidden="true" />
      {t(locale, "waveDiscoveryScore.labels.scores")}
    </button>
  );
}
