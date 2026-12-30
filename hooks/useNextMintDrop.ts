import { useMemo } from "react";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import { useWaveById } from "@/hooks/useWaveById";
import { useWaveDecisions } from "@/hooks/waves/useWaveDecisions";
import { getRenderableWaveDecisionWinners } from "@/helpers/waves/wave-decision.helpers";
import { toApiWaveMin } from "@/helpers/waves/wave.helpers";
import type { ApiDropV2View } from "@/services/api/drop-v2-view.types";

type NextMintDropState = {
  readonly nextMint: ApiDropV2View | null;
  readonly nextMintTitle: string | null;
  readonly waveId: string | null;
  readonly nextDecisionTime: number | null;
  readonly isReady: boolean;
  readonly isSettingsLoaded: boolean;
  readonly isFetching: boolean;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly decisionsUpdatedAt: number | null;
  readonly isFetchedAfterMount: boolean;
};

export const useNextMintDrop = ({
  winnerRequestScope,
  enabled = true,
}: {
  readonly enabled?: boolean;
  readonly winnerRequestScope?: string | undefined;
} = {}): NextMintDropState => {
  const { seizeSettings, isLoaded, loadError } = useSeizeSettings();
  const waveId = seizeSettings.memes_wave_id;
  const { wave } = useWaveById(waveId, {
    enabled: enabled && !!waveId,
  });

  const {
    decisionPoints,
    dataUpdatedAt,
    isFetching,
    isLoading,
    isError,
    isFetchedAfterMount,
    hasLoadedDecisions,
  } = useWaveDecisions({
    waveId: waveId ?? "",
    enabled: enabled && !!waveId,
    pageSize: 1,
    requestScope: winnerRequestScope,
  });

  const latestDecision = decisionPoints[decisionPoints.length - 1];
  const rawNextMint = (getRenderableWaveDecisionWinners(
    latestDecision?.winners ?? []
  )[0]?.drop ?? null) as ApiDropV2View | null;
  const currentWave = wave?.id === waveId ? wave : undefined;
  const nextMint = useMemo(
    () =>
      rawNextMint && currentWave
        ? { ...rawNextMint, wave: toApiWaveMin(currentWave) }
        : rawNextMint,
    [rawNextMint, currentWave]
  );

  const nextMintTitle =
    nextMint?.title ??
    nextMint?.metadata.find((m) => m.data_key === "title")?.data_value ??
    null;

  return {
    nextMint,
    nextMintTitle,
    waveId,
    nextDecisionTime:
      wave?.id === waveId ? (wave.wave.next_decision_time ?? null) : null,
    isReady: isLoaded && !!waveId,
    isSettingsLoaded: isLoaded,
    isFetching: isFetching || (!isLoaded && !!waveId),
    isLoading: (!isLoaded && !loadError) || (!!waveId && isLoading),
    decisionsUpdatedAt: hasLoadedDecisions ? dataUpdatedAt : null,
    // The homepage uses a fresh query scope and waits for a successful response.
    isFetchedAfterMount:
      winnerRequestScope === undefined
        ? isFetchedAfterMount
        : hasLoadedDecisions,
    isError: (!isLoaded && !!loadError) || (!!waveId && isError),
  };
};
