"use client";

import { useEffect } from "react";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { useWaveEligibility } from "@/contexts/wave/WaveEligibilityContext";
import { markMobileLaunchStep } from "@/utils/monitoring/mobileLaunchTiming";
import { getWaveReplyEligibility } from "@/helpers/waves/wave-chat-replies.helpers";

export function useWaveRegistration(waveId: string, wave: ApiWave | undefined) {
  const {
    registerWave,
    serverFeedSeed: { completeInitialRegistration },
  } = useMyStream();
  const { updateEligibility } = useWaveEligibility();
  const metadataWaveId = wave?.id;

  useEffect(() => {
    registerWave(waveId, true);
    completeInitialRegistration(waveId);
  }, [completeInitialRegistration, registerWave, waveId]);

  useEffect(() => {
    if (!metadataWaveId) {
      return;
    }

    markMobileLaunchStep("wave_metadata_loaded");
  }, [metadataWaveId]);

  useEffect(() => {
    if (!wave) {
      return;
    }

    updateEligibility(wave.id, {
      authenticated_user_eligible_to_chat:
        wave.chat.authenticated_user_eligible,
      authenticated_user_eligible_to_reply: getWaveReplyEligibility(wave.chat),
      authenticated_user_eligible_to_vote:
        wave.voting.authenticated_user_eligible,
      authenticated_user_eligible_to_participate:
        wave.participation.authenticated_user_eligible,
      authenticated_user_admin: wave.wave.authenticated_user_eligible_for_admin,
    });
  }, [updateEligibility, wave]);
}
