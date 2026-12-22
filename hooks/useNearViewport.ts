"use client";

import {
  useCallback,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";

type VisibilityListener = (visible: boolean) => void;
interface ViewportObserver {
  readonly observer: IntersectionObserver;
  readonly listeners: Map<Element, Set<VisibilityListener>>;
}

// Deliver a viewport's rows together so React can mount them in one batch.
const viewports = new WeakMap<
  Element | Document,
  Map<string, ViewportObserver>
>();

function observeNearViewport(
  root: Element | null,
  rootMargin: string,
  element: Element,
  listener: VisibilityListener
) {
  const key = root ?? document;
  let margins = viewports.get(key);
  if (!margins) {
    margins = new Map();
    viewports.set(key, margins);
  }
  let viewport = margins.get(rootMargin);
  if (!viewport) {
    const listeners = new Map<Element, Set<VisibilityListener>>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          listeners
            .get(entry.target)
            ?.forEach((notify) => notify(entry.isIntersecting));
        }
      },
      { root, rootMargin }
    );
    viewport = { observer, listeners };
    margins.set(rootMargin, viewport);
  }
  const { observer, listeners } = viewport;
  const subscribers = listeners.get(element) ?? new Set<VisibilityListener>();
  if (!subscribers.size) {
    listeners.set(element, subscribers);
    observer.observe(element);
  }
  subscribers.add(listener);
  return () => {
    if (!subscribers.delete(listener) || subscribers.size) return;
    if (listeners.get(element) !== subscribers) return;
    listeners.delete(element);
    if (listeners.size) {
      observer.unobserve(element);
    } else {
      observer.disconnect();
      if (margins.get(rootMargin) === viewport) margins.delete(rootMargin);
    }
  };
}

/** Visibility subscription shared by encrypted rows and individual photos. */
export function useNearViewport(
  targetRef: RefObject<HTMLElement | null>,
  rootMargin: string,
  rootRef?: RefObject<HTMLElement | null>
): boolean {
  const visible = useRef(typeof IntersectionObserver === "undefined");
  const subscribe = useCallback(
    (notify: () => void) => {
      const element = targetRef.current;
      if (!element || typeof IntersectionObserver === "undefined")
        return () => {};
      return observeNearViewport(
        rootRef?.current ?? element.closest("[data-e2ee-scroll]"),
        rootMargin,
        element,
        (next) => {
          if (next !== visible.current) {
            visible.current = next;
            notify();
          }
        }
      );
    },
    [targetRef, rootRef, rootMargin]
  );
  const getSnapshot = useCallback(() => visible.current, []);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
