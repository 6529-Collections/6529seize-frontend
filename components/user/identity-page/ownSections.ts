"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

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

const FORM_SECTIONS: readonly string[] = [DETAILS_SECTION, HANDLE_SECTION];

function openWith(id: string): ReadonlySet<string> {
  const open = new Set(state.open);
  if (FORM_SECTIONS.includes(id)) {
    for (const form of FORM_SECTIONS) open.delete(form);
  }
  return open.add(id);
}

/** Opens a section and brings it into view once it shows. */
export function openOwnSection(id: string): void {
  // Editors focus their dialog title. Only inline sections scroll the page.
  update({
    open: openWith(id),
    scrollTo: FORM_SECTIONS.includes(id) ? null : id,
  });
}

export function closeOwnSection(id: string): void {
  const open = new Set(state.open);
  open.delete(id);
  update({ open, scrollTo: null });
}

/** Opens or closes a section where the person is already looking. */
export function toggleOwnSection(id: string): void {
  if (state.open.has(id)) {
    closeOwnSection(id);
  } else {
    update({ open: openWith(id), scrollTo: null });
  }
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
 * How long a section brought into view is kept there while the page settles.
 * @api Exported for the page's tests.
 */
export const KEEP_IN_VIEW_MS = 3000;
/** What the person does that ends keeping it there: they move the page. */
const PERSON_MOVES = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
/**
 * How long the page's own scrolls after a navigation can run (Next.js
 * scrolls a frame later): a scroll then isn't taken as the person's.
 */
const OWN_SCROLLS_MS = 250;

/**
 * Scrolls `element` to the top of the window, below the room its
 * scroll-margin keeps, and keeps it there for a moment: parts above it
 * that finish reading later change their height, and Next.js's own scroll
 * after a navigation runs a frame later. It stops once the person moves
 * the page: by wheel, touch, pointer or key, or by any scroll this code
 * didn't make, such as a scrollbar drag or a screen reader moving through
 * the page. It returns what stops it sooner.
 */
function keepInView(element: HTMLElement): () => void {
  const startedMs = Date.now();
  // Where this code last left the window: a scroll elsewhere isn't its own.
  let placedY = 0;
  const scroll = () => {
    element.scrollIntoView({ block: "start" });
    placedY = globalThis.scrollY;
  };
  scroll();
  let frame: number | undefined = globalThis.requestAnimationFrame(() => {
    frame = undefined;
    scroll();
  });
  const observer =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => {
          frame ??= globalThis.requestAnimationFrame(() => {
            frame = undefined;
            scroll();
          });
        });
  observer?.observe(globalThis.document.body);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    observer?.disconnect();
    if (frame !== undefined) {
      globalThis.cancelAnimationFrame(frame);
      frame = undefined;
    }
    if (timer !== undefined) {
      globalThis.clearTimeout(timer);
      timer = undefined;
    }
    for (const type of PERSON_MOVES) {
      globalThis.removeEventListener(type, stop);
    }
    globalThis.removeEventListener("scroll", scrolled);
  };
  function scrolled() {
    if (
      Date.now() - startedMs >= OWN_SCROLLS_MS &&
      Math.abs(globalThis.scrollY - placedY) > 1
    ) {
      stop();
    }
  }
  timer = globalThis.setTimeout(stop, KEEP_IN_VIEW_MS);
  for (const type of PERSON_MOVES) {
    globalThis.addEventListener(type, stop, { passive: true });
  }
  globalThis.addEventListener("scroll", scrolled, { passive: true });
  return stop;
}

/**
 * Brings a section of this tab into view once it is on the page, when a
 * link names it: by its #fragment (from another tab, or from
 * /network/identity), or through `openOwnSection` (the header's links).
 * The tab's sections show after the chain's reads; `ready` says they are
 * drawn. Each request is brought into view once, and kept there while the
 * page settles.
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
  const stopKeeping = useRef<(() => void) | null>(null);
  useEffect(() => () => stopKeeping.current?.(), []);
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
    stopKeeping.current?.();
    globalThis.document
      .getElementById(`${requested}-heading`)
      ?.focus({ preventScroll: true });
    stopKeeping.current = keepInView(element);
    update({ ...state, scrollTo: null });
  }, [ready, requested, key]);
}
