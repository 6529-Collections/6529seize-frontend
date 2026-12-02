"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { applyDelayJitter } from "@/helpers/jitter.helpers";
import { shouldResyncOnResume } from "@/helpers/resumeSync.helpers";
import { WsMessageType } from "@/helpers/Types";
import { useNativeAppActivity } from "@/hooks/useNativeAppActivity";
import type { E2eeEngine } from "@/lib/e2ee/types";
import { getNativeAppActivity } from "@/services/app-activity/native-app-activity";
import { useWebSocket } from "@/services/websocket/useWebSocket";
import {
  WEBSOCKET_RECONNECT_RESYNC_STAGGER_MAX_MS,
  WebSocketStatus,
} from "@/services/websocket/WebSocketTypes";

/** Recover missed ciphertext through the engine, which is outside React Query. */
export function useE2eeRecoverySync(
  engine: E2eeEngine | null,
  onEncryptedInbox: boolean
): void {
  const active = useNativeAppActivity();
  const { status, subscribe } = useWebSocket();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);
  const lastSyncAt = useRef(0);
  const previous = useRef({ engine, active, status, onEncryptedInbox });

  const requestSync = useEffectEvent((stagger = false) => {
    if (!engine) return;
    pending.current = true;
    if (
      !getNativeAppActivity() ||
      document.visibilityState === "hidden" ||
      timer.current !== null
    )
      return;
    const delay = stagger
      ? applyDelayJitter(WEBSOCKET_RECONNECT_RESYNC_STAGGER_MAX_MS / 2, 1)
      : 50;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (
        !getNativeAppActivity() ||
        document.visibilityState === "hidden" ||
        engine.getStatus() !== "ready"
      )
        return;
      pending.current = false;
      lastSyncAt.current = Date.now();
      // The engine coalesces overlapping passes and retains local data on
      // failure. Existing encrypted read synchronization is unchanged.
      void engine.sync().catch(() => undefined);
    }, delay);
  });

  useEffect(() => {
    pending.current = false;
    // The new engine owns its initial sync and a fresh browser-resume window.
    lastSyncAt.current = Date.now();
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      pending.current = false;
    };
  }, [engine]);

  useEffect(() => {
    const before = previous.current;
    previous.current = { engine, active, status, onEncryptedInbox };
    // A newly created engine already runs an initial sync.
    if (!engine || before.engine !== engine) return;
    const reconnected =
      status === WebSocketStatus.CONNECTED && before.status !== status;
    const resumed = active && !before.active;
    const entered = onEncryptedInbox && !before.onEncryptedInbox;
    if (pending.current || reconnected || resumed || entered) {
      requestSync(reconnected && !resumed && !entered);
    }
    // Cancel a queued pass when its lifecycle context changes. The next
    // effect retains the pending intent and schedules it only while visible.
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [active, engine, onEncryptedInbox, status]);

  useEffect(() => {
    const unsubscribe = subscribe(WsMessageType.RESYNC_REQUIRED, () =>
      requestSync(true)
    );
    return () => unsubscribe();
  }, [subscribe]);

  useEffect(() => {
    if (!engine) return;
    let hiddenSince = document.visibilityState === "hidden" ? Date.now() : null;
    const resume = () => {
      if (document.visibilityState === "hidden") {
        hiddenSince ??= Date.now();
        return;
      }
      const shouldSync =
        pending.current ||
        shouldResyncOnResume({
          now: Date.now(),
          hiddenSince,
          lastSyncAt: lastSyncAt.current,
        });
      hiddenSince = null;
      if (shouldSync) requestSync();
    };
    const online = () => requestSync();
    document.addEventListener("visibilitychange", resume);
    globalThis.addEventListener("focus", resume);
    globalThis.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      globalThis.removeEventListener("focus", resume);
      globalThis.removeEventListener("online", online);
    };
  }, [engine]);
}
