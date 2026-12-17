import type {
  WavePilotRequest,
  WavePilotResponse,
} from "@/types/desktop-shell";
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";

type Request = (command: WavePilotRequest) => Promise<WavePilotResponse>;

// Desktop accepts one request at a time, even across close/reopen and profile
// changes. Only the completion signal is shared, never a reply or a command.
let bridgeBusy: Promise<void> | undefined;

export function useWavePilotBridge(request: Request) {
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const isActive = () => active.current;
  return async function call(command: WavePilotRequest) {
    while (bridgeBusy) await bridgeBusy;
    if (!isActive()) return null;
    let release!: () => void;
    bridgeBusy = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      const response = await request(command);
      return isActive() ? response : null;
    } finally {
      bridgeBusy = undefined;
      release();
    }
  };
}

const INTERVAL = 5000;
const MAX_DELAY = 60000;

function visible() {
  return document.visibilityState === "visible" && navigator.onLine;
}

export function useWavePilotSync(
  enabled: boolean,
  sync: () => Promise<boolean | null>
) {
  const check = useEffectEvent(sync);
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let running = false;
    let failures = 0;
    let timer: number | undefined;
    const canPoll = () => !stopped && visible();
    async function poll() {
      if (running || !canPoll()) return;
      running = true;
      try {
        // A foreground request owns the bridge. Never queue polling behind it.
        const result = bridgeBusy ? null : await check();
        if (result !== null) failures = result ? 0 : Math.min(4, failures + 1);
      } finally {
        running = false;
        if (canPoll()) {
          const delay = Math.min(
            MAX_DELAY,
            Math.min(50000, INTERVAL * 2 ** failures) *
              (0.8 + Math.random() * 0.4)
          );
          timer = window.setTimeout(() => void poll(), delay);
        }
      }
    }
    function catchUp() {
      window.clearTimeout(timer);
      void poll();
    }
    window.addEventListener("focus", catchUp);
    window.addEventListener("online", catchUp);
    window.addEventListener("offline", catchUp);
    document.addEventListener("visibilitychange", catchUp);
    catchUp();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener("focus", catchUp);
      window.removeEventListener("online", catchUp);
      window.removeEventListener("offline", catchUp);
      document.removeEventListener("visibilitychange", catchUp);
    };
  }, [enabled]);
}
