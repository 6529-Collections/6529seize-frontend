"use client";

import { useEffect, useSyncExternalStore } from "react";

/** The handle section: "Change your handle" in the header opens it. */
export const HANDLE_SECTION = "chain-identity-handle";
/** The details section: "Edit your details" opens it. */
export const DETAILS_SECTION = "chain-identity-profile";

/**
 * Which of your identity's change sections are open on its page, and one
 * to bring into view. The header's links and the tabs share it, so a link
 * on any tab opens its section on the tab that holds it.
 */
interface OwnSections {
  readonly open: ReadonlySet<string>;
  readonly scrollTo: string | null;
}

const NONE_OPEN: ReadonlySet<string> = new Set();
let state: OwnSections = { open: NONE_OPEN, scrollTo: null };
const listeners = new Set<() => void>();

const update = (next: OwnSections) => {
  state = next;
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Opens a section and brings it into view once it shows. */
export function openOwnSection(id: string): void {
  update({ open: new Set(state.open).add(id), scrollTo: id });
}

/** Opens or closes a section where the person is already looking. */
export function toggleOwnSection(id: string): void {
  const open = new Set(state.open);
  if (open.has(id)) {
    open.delete(id);
  } else {
    open.add(id);
  }
  update({ open, scrollTo: null });
}

/** Closes them all, as a fresh page has them. */
export function closeOwnSections(): void {
  update({ open: NONE_OPEN, scrollTo: null });
}

/** The open sections; the server and the first render have none open. */
export function useOwnSections(): ReadonlySet<string> {
  return useSyncExternalStore(
    subscribe,
    () => state.open,
    () => NONE_OPEN
  );
}

/**
 * Brings a section of this tab into view once it is on the page, when a
 * link names it: by its #fragment (from another tab, or from
 * /network/identity), or through `openOwnSection` (the header's links).
 * The tab's sections show after the chain's reads; `ready` says they are
 * drawn. Each request is brought into view once.
 */
export function useBringIntoView(
  ready: boolean,
  sections: readonly string[]
): void {
  const requested = useSyncExternalStore(
    subscribe,
    () => state.scrollTo,
    () => null
  );
  const key = sections.join(" ");
  useEffect(() => {
    const id = globalThis.location.hash.slice(1);
    if (id !== "" && key.split(" ").includes(id)) {
      openOwnSection(id);
    }
  }, [key]);
  useEffect(() => {
    if (!ready || requested === null || !key.split(" ").includes(requested)) {
      return;
    }
    const element = globalThis.document.getElementById(requested);
    if (!element) {
      return;
    }
    element.scrollIntoView({ block: "start" });
    update({ ...state, scrollTo: null });
  }, [ready, requested, key]);
}
