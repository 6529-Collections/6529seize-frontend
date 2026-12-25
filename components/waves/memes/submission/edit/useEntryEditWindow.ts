"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { MemesSubmissionIdentity } from "../hooks/useMemesSubmissionIdentity";
import { useAuth } from "@/components/auth/Auth";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import {
  useWaveMovedToChain,
  useWavesWritesPaused,
} from "@/hooks/useWavesMovePhase";
import { isEntryEditEnabled } from "./entryEditFeature";
import {
  getEntryEditDeadline,
  getEntryEditMinutesLeft,
} from "./entryEditWindow";

const getServerSnapshot = () => 0;

/**
 * Whole minutes left before `deadline`, 0 once it has passed. Re-renders
 * once a minute while open, at the deadline, and when the window regains
 * focus (timers can be throttled in the background).
 */
export function useEntryEditMinutesLeft(deadline: number | null): number {
  const getSnapshot = useCallback(
    () => getEntryEditMinutesLeft(deadline, Date.now()),
    [deadline]
  );
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (deadline === null || Date.now() >= deadline) return () => {};
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const schedule = () => {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return;
        // Wake at the next whole-minute boundary of the time left.
        const delay = remaining % 60_000 || 60_000;
        timeout = setTimeout(() => {
          onChange();
          schedule();
        }, delay + 1);
      };
      schedule();
      globalThis.addEventListener("focus", onChange);
      return () => {
        if (timeout !== undefined) clearTimeout(timeout);
        globalThis.removeEventListener("focus", onChange);
      };
    },
    [deadline]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * The artist's own active Meme card entry in a wave that stays on 6529.io:
 * `editable` when it could be edited by time alone, and the whole minutes of
 * its first 15 minutes left (0 once they have passed or when not editable).
 * Never editable while entry editing is off.
 */
export function useEntryEditWindowState(drop: ExtendedDrop): {
  readonly editable: boolean;
  readonly minutesLeft: number;
} {
  const hasProfileSession = canReplyFromSession(useAuth());
  const { isAuthor, isWinner } = useDropInteractionRules(drop);
  const writesPaused = useWavesWritesPaused();
  const movedToChain = useWaveMovedToChain(drop.wave);
  const editable =
    isEntryEditEnabled() &&
    hasProfileSession &&
    isAuthor &&
    !isWinner &&
    !writesPaused &&
    !movedToChain &&
    drop.drop_type === ApiDropType.Participatory &&
    !drop.id.startsWith("temp-");
  const minutesLeft = useEntryEditMinutesLeft(
    editable ? getEntryEditDeadline(drop.created_at) : null
  );
  return { editable, minutesLeft: editable ? minutesLeft : 0 };
}

/** Once an edit can no longer be saved, the form offers no Save. */
export function useEditableSubmissionIdentity(
  identity: MemesSubmissionIdentity,
  closed: boolean
): MemesSubmissionIdentity {
  return useMemo(
    () => (closed ? { ...identity, canSubmit: false } : identity),
    [closed, identity]
  );
}
