"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";
import { getCompetitionRoute } from "@/helpers/competition.helpers";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";

export function useMainStageTabPrefetch(
  wave: ApiWave | undefined,
  enabled: boolean
) {
  const router = useRouter();
  const competition = presentationCompetition(wave);
  const mainStageId = competition?.capabilities.includes(
    ApiCompetitionCapability.MainStage
  )
    ? competition.id
    : undefined;
  const waveId = wave?.id;

  useEffect(() => {
    if (!enabled || !waveId || !mainStageId) return;
    const route = getCompetitionRoute(waveId, mainStageId);
    for (const tab of ["leaderboard", "decisions", "votes"]) {
      router.prefetch(`${route}?tab=${tab}`);
    }
  }, [enabled, mainStageId, router, waveId]);
}
