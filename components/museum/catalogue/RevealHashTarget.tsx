"use client";

import { useEffect } from "react";

/** Opens every closed disclosure around the element the address points to. */
function openDetailsAround(target: Element | null): boolean {
  let opened = false;
  let closed = target?.closest("details:not([open])") ?? null;
  while (closed instanceof HTMLDetailsElement) {
    closed.open = true;
    opened = true;
    closed = closed.parentElement?.closest("details:not([open])") ?? null;
  }
  return opened;
}

function hashTarget(): Element | null {
  const raw = globalThis.location.hash.slice(1);
  if (!raw) return null;
  try {
    return document.getElementById(decodeURIComponent(raw));
  } catch {
    return document.getElementById(raw);
  }
}

/**
 * Footnote links point into closed Notes sections. Chrome and Firefox open a
 * closed section on fragment navigation; this does the same everywhere else.
 */
export function RevealHashTarget() {
  useEffect(() => {
    const reveal = () => {
      const target = hashTarget();
      if (openDetailsAround(target)) target?.scrollIntoView({ block: "start" });
    };
    reveal();
    globalThis.addEventListener("hashchange", reveal);
    return () => globalThis.removeEventListener("hashchange", reveal);
  }, []);
  return null;
}
