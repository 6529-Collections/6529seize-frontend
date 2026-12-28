"use client";

import { useSyncExternalStore } from "react";

import { runWhenIdle } from "@/components/utils/lazy-load/runWhenIdle";

const STARTUP_DELAY_MS = 2000;

// One wait per page load, shared by every caller.
const listeners = new Set<() => void>();
let hasSettled = false;
let cancelWait: (() => void) | undefined;

function waitForStartup(): () => void {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    if (cancelled) return;
    hasSettled = true;
    listeners.forEach((listener) => listener());
  };
  const start = () => {
    timer = setTimeout(() => runWhenIdle(settle), STARTUP_DELAY_MS);
  };

  if (document.readyState === "complete") {
    start();
  } else {
    window.addEventListener("load", start, { once: true });
  }

  return () => {
    cancelled = true;
    clearTimeout(timer);
    window.removeEventListener("load", start);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!hasSettled) cancelWait ??= waitForStartup();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      cancelWait?.();
      cancelWait = undefined;
    }
  };
}

const subscribeToNothing = () => () => undefined;
const getSnapshot = () => hasSettled;
const getServerSnapshot = () => false;

/**
 * Turns true once, when the page has loaded, two seconds have passed and the
 * browser is idle. Stays false while disabled.
 */
export function useAfterStartup(enabled: boolean): boolean {
  const isReady = useSyncExternalStore(
    enabled ? subscribe : subscribeToNothing,
    getSnapshot,
    getServerSnapshot
  );
  return enabled && isReady;
}
