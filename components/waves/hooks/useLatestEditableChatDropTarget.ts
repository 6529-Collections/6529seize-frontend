"use client";

import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getDropEditDeadline } from "@/helpers/waves/drop-edit-window";
import { isEntryDrop } from "@/helpers/waves/entry-drop.helpers";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import type { WaveMessages } from "@/contexts/wave/hooks/types";
import type { Listener as WaveMessagesListener } from "@/contexts/wave/hooks/useWaveMessagesStore";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import { useCallback, useEffect, useState } from "react";
import { getLatestEditableChatDrop } from "../utils/getLatestEditableChatDrop";

type LatestEditableChatDropTarget = {
  readonly id: string;
  readonly serialNo: number;
  readonly editUntil: number | null;
  /** The post has a poll, which can't be edited while its wave moves. */
  readonly hasPoll: boolean;
  /**
   * The post is a decision entry the API still types as chat, which can't be
   * edited on this site while its wave moves either.
   */
  readonly isEntry: boolean;
};

type ConnectedProfile = Pick<ApiIdentity, "id" | "handle"> | null | undefined;

type TargetState = {
  readonly waveId: string;
  readonly connectedProfileId: string | null;
  readonly connectedProfileHandle: string | null;
  readonly isProxyMode: boolean;
  readonly target: LatestEditableChatDropTarget | null;
};

const getTargetFromWaveMessages = ({
  waveMessages,
  waveId,
  connectedProfileId,
  connectedProfileHandle,
  isProxyMode,
}: {
  readonly waveMessages: WaveMessages | undefined;
  readonly waveId: string;
  readonly connectedProfileId: string | null;
  readonly connectedProfileHandle: string | null;
  readonly isProxyMode: boolean;
}): LatestEditableChatDropTarget | null => {
  const connectedProfile =
    connectedProfileId || connectedProfileHandle
      ? {
          id: connectedProfileId ?? "",
          handle: connectedProfileHandle ?? "",
        }
      : null;
  const latestDrop = getLatestEditableChatDrop({
    drops: waveMessages?.drops,
    waveId,
    connectedProfile,
    isProxyMode,
  });

  return latestDrop
    ? {
        id: latestDrop.id,
        serialNo: latestDrop.serial_no,
        editUntil: getDropEditDeadline(latestDrop),
        hasPoll: !!latestDrop.poll,
        isEntry: isEntryDrop(latestDrop),
      }
    : null;
};

export function useLatestEditableChatDropTarget({
  waveId,
  connectedProfile,
  isProxyMode,
}: {
  readonly waveId: string;
  readonly connectedProfile: ConnectedProfile;
  readonly isProxyMode: boolean;
}): LatestEditableChatDropTarget | null {
  const { waveMessagesStore } = useMyStreamActions();
  const { getData, subscribe, unsubscribe } = waveMessagesStore;
  const connectedProfileId = connectedProfile?.id ?? null;
  const connectedProfileHandle = connectedProfile?.handle ?? null;
  const hasEditableProfile = Boolean(
    connectedProfileId || connectedProfileHandle
  );

  const getTarget = useCallback(
    (waveMessages: WaveMessages | undefined) =>
      getTargetFromWaveMessages({
        waveMessages,
        waveId,
        connectedProfileId,
        connectedProfileHandle,
        isProxyMode,
      }),
    [connectedProfileHandle, connectedProfileId, isProxyMode, waveId]
  );

  const createTargetState = useCallback(
    (waveMessages: WaveMessages | undefined): TargetState => ({
      waveId,
      connectedProfileId,
      connectedProfileHandle,
      isProxyMode,
      target: getTarget(waveMessages),
    }),
    [connectedProfileHandle, connectedProfileId, getTarget, isProxyMode, waveId]
  );

  const [targetState, setTargetState] = useState<TargetState>(() =>
    createTargetState(getData(waveId))
  );

  useEffect(() => {
    const updateTarget = (waveMessages: WaveMessages | undefined) => {
      const nextState = createTargetState(waveMessages);

      setTargetState((currentState) => {
        if (
          currentState.waveId === nextState.waveId &&
          currentState.connectedProfileId === nextState.connectedProfileId &&
          currentState.connectedProfileHandle ===
            nextState.connectedProfileHandle &&
          currentState.isProxyMode === nextState.isProxyMode &&
          currentState.target?.id === nextState.target?.id &&
          currentState.target?.serialNo === nextState.target?.serialNo &&
          currentState.target?.editUntil === nextState.target?.editUntil &&
          currentState.target?.hasPoll === nextState.target?.hasPoll &&
          currentState.target?.isEntry === nextState.target?.isEntry
        ) {
          return currentState;
        }

        return nextState;
      });
    };

    const listener: WaveMessagesListener = (waveMessages) => {
      updateTarget(waveMessages);
    };

    if (!hasEditableProfile || isProxyMode) {
      updateTarget(undefined);
      return;
    }

    subscribe(waveId, listener);

    return () => {
      unsubscribe(waveId, listener);
    };
  }, [
    createTargetState,
    hasEditableProfile,
    isProxyMode,
    subscribe,
    unsubscribe,
    waveId,
  ]);

  // A post with a poll, or an entry the API still types as chat, can't be
  // edited while its wave moves to the 6529 Network, so the arrow key leaves
  // it alone.
  const pollEditsPaused = useWavesWritesPaused();
  const target =
    targetState.waveId === waveId &&
    targetState.connectedProfileId === connectedProfileId &&
    targetState.connectedProfileHandle === connectedProfileHandle &&
    targetState.isProxyMode === isProxyMode
      ? targetState.target
      : createTargetState(getData(waveId)).target;
  return pollEditsPaused &&
    (target?.hasPoll === true || target?.isEntry === true)
    ? null
    : target;
}
