"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/Auth";
import { useCompetitionNavigation } from "@/contexts/CompetitionNavigationContext";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";
import { ApiCompetitionComputedPhase } from "@/generated/models/ApiCompetitionComputedPhase";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  getCompetitionIdFromPathname,
  isCompetitionPathname,
} from "@/helpers/competition.helpers";
import { Time } from "@/helpers/time";
import { useWaveCompetitionsTab } from "@/hooks/competitions/useWaveCompetitionsTab";
import { useWave } from "@/hooks/useWave";
import { useWavePollSummary } from "@/hooks/useWaveHasPolls";
import { useWaveNavigationPhases } from "@/hooks/useWaveTimers";
import { useWaveMetadata } from "@/hooks/waves/useWaveMetadata";
import { MyStreamWaveTab } from "@/types/waves.types";
import { useContentTab, WaveVotingState } from "../ContentTabContext";

type TabCompetition = Pick<
  ApiCompetition,
  "id" | "wave_id" | "capabilities" | "type" | "lifecycle" | "computed_phase"
> & {
  readonly chain_id?: ApiCompetition["chain_id"];
  readonly voting: Pick<ApiCompetition["voting"], "ends_at">;
};

// A rolling contest can still be open after its last scheduled decision.
function isSelectedMainStage(
  competition: TabCompetition | undefined,
  waveId: string | undefined,
  selectedId: string | null
): boolean {
  return (
    competition !== undefined &&
    competition.wave_id === waveId &&
    Boolean(selectedId) &&
    (competition.id === selectedId || competition.chain_id === selectedId) &&
    competition.capabilities.includes(ApiCompetitionCapability.MainStage) &&
    competition.type === ApiCompetitionType.Rank &&
    competition.lifecycle === ApiCompetitionLifecycle.Published &&
    (competition.computed_phase ===
      ApiCompetitionComputedPhase.ParticipationOpen ||
      competition.computed_phase === ApiCompetitionComputedPhase.VotingOpen)
  );
}

const getVotingState = (
  isUpcoming: boolean,
  isCompleted: boolean
): WaveVotingState => {
  if (isUpcoming) return WaveVotingState.NOT_STARTED;
  if (isCompleted) return WaveVotingState.ENDED;
  return WaveVotingState.ONGOING;
};

// Register from the content mounted on every surface; the app has its own tab row.
export function useWaveContentTabRegistration(
  wave: ApiWave | undefined,
  competitionOnly: boolean,
  competition?: TabCompetition
) {
  const { updateAvailableTabs } = useContentTab();
  const pathname = usePathname();
  const search = useSearchParams();
  const { connectedProfile, fetchingProfile } = useAuth();
  const hasAuthenticatedProfile = Boolean(connectedProfile?.handle);
  const { flat, nativeCompetition } = useCompetitionNavigation();
  const nativeDefault = flat ? nativeCompetition : null;
  const { isChatWave, isMemesWave, isCurationWave, isRankWave, isApproveWave } =
    useWave(wave);
  const {
    hasCompetitions,
    isPending: competitionsPending,
    hideCompetitionsTab,
    defaultCompetitionId,
    defaultSelectionEnabled,
  } = useWaveCompetitionsTab(wave);
  const selectedId =
    getCompetitionIdFromPathname(pathname) ??
    search.get("competition") ??
    defaultCompetitionId;
  const { hasPolls, isPending: pollsPending } = useWavePollSummary({
    waveId: wave?.id,
    enabled: Boolean(wave),
  });
  const mainStage = isSelectedMainStage(competition, wave?.id, selectedId)
    ? competition
    : undefined;
  const {
    isReady: phasesReady,
    voting: { isUpcoming, isCompleted },
    decisions: { firstDecisionDone },
  } = useWaveNavigationPhases(wave, mainStage?.voting.ends_at);
  const mainStageOpen =
    mainStage !== undefined &&
    (mainStage.voting.ends_at === null ||
      mainStage.voting.ends_at >= Time.currentMillis());
  const votingState = getVotingState(isUpcoming, isCompleted && !mainStageOpen);
  const { isPending: metadataPending } = useWaveMetadata(wave?.id, {
    enabled: isRankWave || isApproveWave,
  });
  const tabsReady =
    !fetchingProfile &&
    !competitionsPending &&
    !pollsPending &&
    !((isRankWave || isApproveWave) && metadataPending);
  const hasSerialTarget = search.get("serialNo") !== null;

  useEffect(() => {
    if (!wave || !phasesReady) return;
    updateAvailableTabs({
      waveId: wave.id,
      tabsReady,
      isMemesWave: nativeDefault ? false : isMemesWave,
      isChatWave: nativeDefault ? true : isChatWave,
      hasPolls,
      hasCompetitions,
      hideCompetitionsTab,
      hasCompetitionConfiguration:
        (!isCompetitionPathname(pathname) || flat || competitionOnly) &&
        (isRankWave || isApproveWave || Boolean(selectedId)),
      defaultCompetitionId: selectedId,
      defaultSelectionEnabled,
      hasAuthenticatedProfile,
      isCurationWave,
      isApproveWave,
      votingState,
      mainStageOpen,
      hasFirstDecisionPassed: firstDecisionDone,
      transientPreferredTab: hasSerialTarget ? MyStreamWaveTab.CHAT : null,
    });
  }, [
    wave,
    phasesReady,
    tabsReady,
    nativeDefault,
    isMemesWave,
    isChatWave,
    hasPolls,
    hasCompetitions,
    hideCompetitionsTab,
    pathname,
    flat,
    competitionOnly,
    isRankWave,
    isApproveWave,
    selectedId,
    defaultSelectionEnabled,
    hasAuthenticatedProfile,
    isCurationWave,
    votingState,
    mainStageOpen,
    firstDecisionDone,
    hasSerialTarget,
    updateAvailableTabs,
  ]);
}
