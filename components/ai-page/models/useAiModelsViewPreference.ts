"use client";

import { useState, useSyncExternalStore } from "react";

export type View = "cards" | "table";

const VIEW_KEY = "6529-ai-models-view";
const PHONE = "(max-width: 639px)";

function noSubscription(): () => void {
  return () => undefined;
}

function readStoredView(): View | null {
  try {
    const value = globalThis.localStorage.getItem(VIEW_KEY);
    return value === "cards" || value === "table" ? value : null;
  } catch {
    return null;
  }
}

function noView(): View | null {
  return null;
}

function storeView(view: View): void {
  try {
    globalThis.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // The choice holds for this visit only.
  }
}

function subscribePhone(change: () => void): () => void {
  if (typeof globalThis.matchMedia !== "function") {
    return () => undefined;
  }
  const query = globalThis.matchMedia(PHONE);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

function isPhone(): boolean {
  return (
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia(PHONE).matches
  );
}

function notPhone(): boolean {
  return false;
}

export function useAiModelsViewPreference() {
  const [chosen, setChosen] = useState<View | null>(null);
  const stored = useSyncExternalStore(noSubscription, readStoredView, noView);
  const phone = useSyncExternalStore(subscribePhone, isPhone, notPhone);
  // A phone opens on the table, the shorter page; a visitor's own choice,
  // kept in this browser, wins.
  const view: View = chosen ?? stored ?? (phone ? "table" : "cards");
  const setView = (next: View) => {
    setChosen(next);
    storeView(next);
  };
  return { view, setView };
}
