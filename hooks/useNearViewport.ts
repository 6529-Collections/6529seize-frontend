"use client";

import {
  useCallback,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";

type VisibilityListener = (visible: boolean) => void;
interface ObservedTarget {
  readonly subscribers: Set<VisibilityListener>;
  visible: boolean;
}
interface ViewportObserver {
  readonly observer: IntersectionObserver;
  readonly targets: Map<Element, ObservedTarget>;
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
    const targets = new Map<Element, ObservedTarget>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const target = targets.get(entry.target);
          if (!target) continue;
          target.visible = entry.isIntersecting;
          target.subscribers.forEach((notify) => notify(entry.isIntersecting));
        }
      },
      { root, rootMargin }
    );
    viewport = { observer, targets };
    margins.set(rootMargin, viewport);
  }
  const { observer, targets } = viewport;
  const target = targets.get(element) ?? {
    subscribers: new Set<VisibilityListener>(),
    visible: false,
  };
  if (!target.subscribers.size) {
    targets.set(element, target);
    observer.observe(element);
  }
  target.subscribers.add(listener);
  // Observing a target twice doesn't deliver a second initial entry.
  listener(target.visible);
  return () => {
    if (!target.subscribers.delete(listener) || target.subscribers.size) return;
    if (targets.get(element) !== target) return;
    targets.delete(element);
    if (targets.size) {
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
