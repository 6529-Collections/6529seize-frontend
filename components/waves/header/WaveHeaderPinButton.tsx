"use client";
import "@/i18n/namespaces/wave-sidebar";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";

import React, { useMemo } from "react";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import { useAuth } from "@/components/auth/Auth";
import MyStreamActionTooltip from "@/components/brain/my-stream/MyStreamActionTooltip";
import IconButton from "@/components/utils/button/IconButton";
import {
  usePinnedWavesServer,
  MAX_PINNED_WAVES,
} from "@/hooks/usePinnedWavesServer";
import { getToastErrorDetails } from "@/helpers/toast.helpers";

interface WaveHeaderPinButtonProps {
  readonly waveId: string;
}

const WaveHeaderPinButton: React.FC<WaveHeaderPinButtonProps> = ({
  waveId,
}) => {
  const locale = useBrowserLocale();

  const { waves } = useMyStream();
  const { isAnnouncementsWave, isLoaded: isSettingsLoaded } =
    useSeizeSettings();
  const { pinnedIds, isOperationInProgress, canPinWave, pinWave, unpinWave } =
    usePinnedWavesServer();
  const { setToast, connectedProfile, activeProfileProxy } = useAuth();

  const isCurrentlyProcessing = isOperationInProgress(waveId);
  const isPinned = pinnedIds.includes(waveId);
  const isOfficialWave = useMemo(
    () => waves.list.some((wave) => wave.id === waveId && wave.isOfficial),
    [waves.list, waveId]
  );
  const canPinCurrentWave = useMemo(
    () => canPinWave(waveId),
    [canPinWave, waveId]
  );

  const ariaLabel = isPinned
    ? t(locale, "waves.sidebar.pinControl.unpinAriaLabel")
    : t(locale, "waves.sidebar.pinControl.pinAriaLabel");
  const tooltipContent =
    isPinned || canPinCurrentWave
      ? ariaLabel
      : t(locale, "waves.sidebar.pinControl.limitTooltip", {
          count: formatInteger(locale, MAX_PINNED_WAVES),
        });

  // Don't render if user is not authenticated or using proxy
  if (!connectedProfile?.handle || activeProfileProxy) {
    return null;
  }

  if (isOfficialWave) {
    return null;
  }

  if (!isPinned && !isSettingsLoaded) {
    return null;
  }

  if (isAnnouncementsWave(waveId) && !isPinned) {
    return null;
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();

    if (isCurrentlyProcessing) {
      return;
    }

    void (async () => {
      try {
        if (isPinned) {
          await unpinWave(waveId);
          return;
        }

        if (!canPinWave(waveId)) {
          setToast({
            type: "error",
            title: t(locale, "waveStreamControls.pinnedWavesMaximumReached", {
              value: formatInteger(locale, MAX_PINNED_WAVES),
            }),
            description: t(locale, "waveStreamControls.unpinAnotherWaveFirst"),
          });
          return;
        }

        await pinWave(waveId);
      } catch (error: unknown) {
        console.error("Error updating wave pin status:", error);

        setToast({
          type: "error",
          title: isPinned
            ? t(locale, "waveStreamControls.waveUnpinFailed")
            : t(locale, "waveStreamControls.wavePinFailed"),
          description: t(locale, "waveStreamControls.tryAgainMessage"),
          details: getToastErrorDetails(error),
        });
      }
    })();
  };

  return (
    <>
      <IconButton
        layout="notification-mute"
        variant="ghost"
        onClick={handleClick}
        disabled={isCurrentlyProcessing}
        className={
          isCurrentlyProcessing
            ? "tw-cursor-not-allowed tw-opacity-50"
            : undefined
        }
        aria-label={ariaLabel}
        data-tooltip-id={`wave-header-pin-${waveId}`}
        data-tooltip-content={tooltipContent}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill={isPinned ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`tw-size-4 tw-flex-shrink-0 ${isPinned ? "tw-rotate-[-45deg]" : ""}`}
          aria-hidden="true"
        >
          <path d="M12 17v5" />
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
        </svg>
      </IconButton>
      <MyStreamActionTooltip id={`wave-header-pin-${waveId}`} />
    </>
  );
};

export default WaveHeaderPinButton;
