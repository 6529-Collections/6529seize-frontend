import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";
import React from "react";

interface UnifiedWavesListEmptyProps {
  readonly sortedWaves: MinimalWave[];
  readonly isFetching: boolean;
  readonly isFetchingNextPage: boolean;
  readonly emptyMessage?: string | undefined;
}

const UnifiedWavesListEmpty: React.FC<UnifiedWavesListEmptyProps> = ({
  sortedWaves,
  isFetching,
  isFetchingNextPage,
  emptyMessage,
}) => {
  const locale = useBrowserLocale();

  if (sortedWaves.length > 0 || isFetching || isFetchingNextPage) {
    return null;
  }

  return (
    <div className="tw-px-5 tw-py-4 tw-text-center tw-text-iron-500">
      <p className="tw-text-sm">
        {emptyMessage ?? t(locale, "waveStreamControls.noWavesToDisplay")}
      </p>
    </div>
  );
};

export default UnifiedWavesListEmpty;
