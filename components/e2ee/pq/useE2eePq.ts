"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import type { E2eeEngine, E2eePqState } from "@/lib/e2ee/types";

const noopSubscribe = () => () => undefined;
const getNullState = () => null;

/**
 * The engine's post-quantum device approval state (D258(b)), re-read on
 * every engine change. `getPqState` returns the same object until something
 * in it changes, so it is a stable external-store snapshot.
 */
export function useE2eePqState(engine: E2eeEngine | null): E2eePqState | null {
  const subscribe = useCallback(
    (listener: () => void) =>
      engine ? engine.subscribe(listener) : noopSubscribe(),
    [engine]
  );
  const getState = useCallback(
    () => (engine ? engine.getPqState() : null),
    [engine]
  );
  return useSyncExternalStore(subscribe, getState, getNullState);
}

export interface E2eePqView {
  readonly engine: E2eeEngine;
  readonly pq: E2eePqState;
}

/**
 * Post-quantum device approval for the signed-in profile, or null when the
 * screens for it don't apply: encrypted messages aren't ready on this
 * device, or the server has no device approval.
 */
export function useE2eePq(): E2eePqView | null {
  const { engine, status } = useE2ee();
  const pq = useE2eePqState(engine);
  if (!engine || status !== "ready" || !pq?.available) {
    return null;
  }
  return { engine, pq };
}

/**
 * This device waits for approval under the profile's enrolment (and not
 * first for the accept of the profile's new key, `ownKeyChange`).
 */
export const isPqWaiting = (view: E2eePqView): boolean =>
  view.pq.enrolled &&
  view.pq.checked &&
  view.pq.ownKeyChange === null &&
  !view.pq.thisDevice.approved;
