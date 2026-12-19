"use client";

import { useState, useEffect, useMemo } from "react";
import { useLatestTimeBoundary } from "./useLatestTimeBoundary";
import { usePageVisible } from "./usePageVisibility";
import type { ApiWave } from "@/generated/models/ApiWave";
import { Time } from "@/helpers/time";
import type { TimeLeft } from "@/helpers/waves/time.utils";
import {
  calculateTimeLeft,
  calculateLastDecisionTime,
  FALLBACK_START_TIME,
  FALLBACK_END_TIME,
} from "@/helpers/waves/time.utils";

type PhaseState = "UPCOMING" | "IN_PROGRESS" | "COMPLETED";

/**
 * Timer results interface
 */
interface WaveTimersResult {
  // Participation time information
  participation: {
    timeLeft: TimeLeft;
    isUpcoming: boolean;
    isInProgress: boolean;
    isCompleted: boolean;
  };

  // Voting time information
  voting: {
    timeLeft: TimeLeft;
    isUpcoming: boolean;
    isInProgress: boolean;
    isCompleted: boolean;
  };

  // Decisions information
  decisions: {
    firstDecisionDone: boolean;
  };
}

/** Navigation needs voting and decision flags, without a countdown. */
export function useWaveNavigationPhases(
  wave: ApiWave | null | undefined,
  competitionEndsAt?: number | null
) {
  const startsAt = wave
    ? (wave.voting.period?.min ?? FALLBACK_START_TIME)
    : Infinity;
  const endsAt = wave ? calculateLastDecisionTime(wave) : FALLBACK_END_TIME;
  const decisionTime = wave?.wave.decisions_strategy?.first_decision_time ?? 0;
  const firstDecision = decisionTime === 0 ? Infinity : decisionTime;
  // Voting remains open at the exact end timestamp.
  const completedAt = endsAt === FALLBACK_END_TIME ? Infinity : endsAt + 1;
  // A rolling Main Stage can stay open beyond the wave's last decision.
  const competitionClosedAt = (competitionEndsAt ?? Infinity) + 1;
  const boundaries = useMemo(
    () => [startsAt, firstDecision, completedAt, competitionClosedAt],
    [startsAt, firstDecision, completedAt, competitionClosedAt]
  );
  const latest = useLatestTimeBoundary(boundaries);
  const isUpcoming = latest === null || latest < startsAt;
  return {
    isReady: latest !== null,
    voting: { isUpcoming, isCompleted: !isUpcoming && latest >= completedAt },
    decisions: {
      firstDecisionDone: latest !== null && latest >= firstDecision,
    },
  };
}

/**
 * Hook for handling timers in waves.
 *
 * This hook is designed to be used separately from useWave to control interval timers.
 * One timer ticks each second while the page is visible; it stops while the
 * page is hidden (or the native app is inactive) and catches up on resume.
 *
 * @param wave The wave object
 * @returns Timer states
 */
export function useWaveTimers(
  wave: ApiWave | null | undefined
): WaveTimersResult {
  const isPageVisible = usePageVisible();
  // Extract time period boundaries with stable fallback values
  const participationStartTime =
    wave?.participation.period?.min ?? FALLBACK_START_TIME;
  const participationEndTime =
    wave?.participation.period?.max ?? FALLBACK_END_TIME;
  const votingStartTime = wave?.voting.period?.min ?? FALLBACK_START_TIME;

  // Calculate the actual voting end time with stable fallback
  const actualVotingEndTime = wave
    ? calculateLastDecisionTime(wave)
    : FALLBACK_END_TIME;

  // State for participation phase
  const [participationPhase, setParticipationPhase] =
    useState<PhaseState>("UPCOMING");
  const [participationTimeLeft, setParticipationTimeLeft] = useState<TimeLeft>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  // State for voting phase
  const [votingTimePhase, setVotingTimePhase] =
    useState<PhaseState>("UPCOMING");
  const [votingTimeLeft, setVotingTimeLeft] = useState<TimeLeft>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  // State for first decision status
  const [isFirstDecisionDone, setIsFirstDecisionDone] =
    useState<boolean>(false);

  // Helper function for one-time calculation of participation time state
  const calculateParticipationTimeState = (): {
    phase: PhaseState;
    timeLeft: TimeLeft;
  } => {
    const now = Time.currentMillis(); // This is ok here as it's only used inside the timer callback

    // Determine phase state
    let newPhaseState: PhaseState;
    if (participationStartTime > now) {
      newPhaseState = "UPCOMING";
    } else if (participationEndTime < now) {
      newPhaseState = "COMPLETED";
    } else {
      newPhaseState = "IN_PROGRESS";
    }

    // Calculate time left
    let timeLeft: TimeLeft = { days: 0, hours: 0, minutes: 0, seconds: 0 };
    if (newPhaseState !== "COMPLETED") {
      const targetTime =
        newPhaseState === "UPCOMING"
          ? participationStartTime
          : participationEndTime;
      timeLeft = calculateTimeLeft(targetTime);
    }

    return { phase: newPhaseState, timeLeft };
  };

  // Helper function for one-time calculation of voting time state
  const calculateVotingTimeState = (): {
    phase: PhaseState;
    timeLeft: TimeLeft;
  } => {
    const now = Time.currentMillis(); // This is ok here as it's only used inside the timer callback

    // Determine phase state
    let newPhaseState: PhaseState;
    if (votingStartTime > now) {
      newPhaseState = "UPCOMING";
    } else if (actualVotingEndTime < now) {
      newPhaseState = "COMPLETED";
    } else {
      newPhaseState = "IN_PROGRESS";
    }

    // Calculate time left
    let timeLeft: TimeLeft = { days: 0, hours: 0, minutes: 0, seconds: 0 };
    if (newPhaseState !== "COMPLETED") {
      const targetTime =
        newPhaseState === "UPCOMING" ? votingStartTime : actualVotingEndTime;
      timeLeft = calculateTimeLeft(targetTime);
    }

    return { phase: newPhaseState, timeLeft };
  };

  // Helper function to determine if first decision is done
  const calculateFirstDecisionStatus = (): boolean => {
    const now = Time.currentMillis(); // This is ok here as it's only used within the timer
    const firstDecisionTime =
      wave?.wave.decisions_strategy?.first_decision_time;

    // If there's no first decision time, consider it not done
    if (!firstDecisionTime) {
      return false;
    }

    // The first decision is done if the current time is past the first decision time
    return now >= firstDecisionTime;
  };

  // Initial calculation and setup of timers
  useEffect(() => {
    if (!wave || !isPageVisible) return;

    // Do initial calculations
    const {
      phase: participationPhaseState,
      timeLeft: participationTimeLeftState,
    } = calculateParticipationTimeState();
    setParticipationPhase(participationPhaseState);
    setParticipationTimeLeft(participationTimeLeftState);

    const { phase: votingPhaseState, timeLeft: votingTimeLeftState } =
      calculateVotingTimeState();
    setVotingTimePhase(votingPhaseState);
    setVotingTimeLeft(votingTimeLeftState);

    // Calculate initial first decision status
    setIsFirstDecisionDone(calculateFirstDecisionStatus());

    // Set up intervals
    const updateParticipationTime = () => {
      const { phase, timeLeft } = calculateParticipationTimeState();
      setParticipationPhase(phase);
      setParticipationTimeLeft(timeLeft);
    };

    const updateVotingTime = () => {
      const { phase, timeLeft } = calculateVotingTimeState();
      setVotingTimePhase(phase);
      setVotingTimeLeft(timeLeft);
    };

    // A single timer updates every value, so each second wakes the page once.
    const timer = setInterval(() => {
      updateParticipationTime();
      updateVotingTime();
      setIsFirstDecisionDone(calculateFirstDecisionStatus());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [
    wave,
    isPageVisible,
    participationStartTime,
    participationEndTime,
    votingStartTime,
    actualVotingEndTime,
  ]);

  return {
    participation: {
      timeLeft: participationTimeLeft,
      isUpcoming: participationPhase === "UPCOMING",
      isInProgress: participationPhase === "IN_PROGRESS",
      isCompleted: participationPhase === "COMPLETED",
    },
    voting: {
      timeLeft: votingTimeLeft,
      isUpcoming: votingTimePhase === "UPCOMING",
      isInProgress: votingTimePhase === "IN_PROGRESS",
      isCompleted: votingTimePhase === "COMPLETED",
    },
    decisions: {
      firstDecisionDone: isFirstDecisionDone,
    },
  };
}
