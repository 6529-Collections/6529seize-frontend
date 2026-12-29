"use client";

import { useAuth } from "@/components/auth/Auth";
import { useEditingDrop } from "@/contexts/EditingDropContext";
import { useWaveChatScrollOptional } from "@/contexts/wave/WaveChatScrollContext";
import { isDropEditWindowOpen } from "@/helpers/waves/drop-edit-window";
import { useCallback } from "react";
import { useLatestEditableChatDropTarget } from "../hooks/useLatestEditableChatDropTarget";

export function useEditLastDropShortcut({
  waveId,
  ready,
}: {
  readonly waveId: string;
  readonly ready: boolean;
}) {
  const { connectedProfile, activeProfileProxy } = useAuth();
  const { setEditingDropId } = useEditingDrop();
  const waveChatScroll = useWaveChatScrollOptional();
  const target = useLatestEditableChatDropTarget({
    waveId,
    connectedProfile,
    isProxyMode: Boolean(activeProfileProxy),
  });

  const handleRequestEditLastDrop = useCallback((): boolean => {
    // The edit window can close while the composer sits idle.
    if (!ready || target === null || !isDropEditWindowOpen(target.editUntil)) {
      return false;
    }

    setEditingDropId(target.id);
    waveChatScroll?.requestScrollToSerialNo({
      waveId,
      serialNo: target.serialNo,
    });
    return true;
  }, [ready, setEditingDropId, target, waveChatScroll, waveId]);

  return {
    canEditLastDropWithArrow: ready && target !== null,
    handleRequestEditLastDrop,
  };
}
