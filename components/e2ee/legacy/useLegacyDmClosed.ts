"use client";

import { useSyncExternalStore } from "react";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { isLegacyDmClosed } from "./legacyDmRetention";

const MINUTE_MS = 60_000;

const subscribeToMinutes = (onChange: () => void) => {
  const timer = globalThis.setInterval(onChange, MINUTE_MS);
  return () => globalThis.clearInterval(timer);
};

// The snapshot is the boolean itself, so components re-render only when it
// changes (once, at the deletion date), not every minute.
const getClosedSnapshot = () => isLegacyDmClosed(Date.now());
// Unknown on the server and during hydration: counts as closed.
const getServerClosedSnapshot = () => true;

/**
 * True once unencrypted ("legacy") DMs are closed: encrypted messages are on
 * and the deletion date has passed. Their history is deleted from 6529's
 * servers, so the app shows no trace of them: no list, no unread count, no
 * drops. False wherever `enabled` is false.
 *
 * Fails closed: on the server and during hydration the device clock is
 * unknown and counts as closed, so nothing of an old DM renders, marks read
 * or fetches on first load. The next render decides from the device clock.
 */
export function useLegacyDmClosed(enabled = true): boolean {
  const closed = useSyncExternalStore(
    subscribeToMinutes,
    getClosedSnapshot,
    getServerClosedSnapshot
  );
  return enabled && isE2eeEnabled() && closed;
}
