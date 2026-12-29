"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { runWhenIdle } from "@/components/utils/lazy-load/runWhenIdle";

const WARMUP_DELAY_MS = 2000;

/**
 * Loads Waves in the background, two seconds after the page has loaded and
 * once the browser is idle. The sidebar imports this only for the members who
 * are likely to open Waves next, so other visitors never download it.
 */
export default function WavesWarmup() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const warm = () => {
      if (!cancelled) router.prefetch("/waves");
    };
    const start = () => {
      timer = setTimeout(() => runWhenIdle(warm), WARMUP_DELAY_MS);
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
  }, [router]);

  return null;
}
