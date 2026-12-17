const INDICATOR = '[class*="tw-animate-pulse"], [class*="tw-animate-\\[ping_"]';

// Home contains lazy-loaded cards whose placeholders can remain mounted for
// the whole visit. Gate only their decorations, never user-initiated media.
export function watchHomeIndicators(root: HTMLElement) {
  if (typeof IntersectionObserver === "undefined") return;

  const visible = new Map<HTMLElement, boolean>();
  const paused = new Set<HTMLElement>();
  const bounded = new Set<HTMLElement>();

  function resume(element: HTMLElement) {
    if (paused.delete(element) && element.style.animationName === "none") {
      element.style.removeProperty("animation-name");
    }
  }

  function sync(element: HTMLElement) {
    if (!document.hidden && visible.get(element)) {
      resume(element);
    } else if (!element.style.animationName) {
      element.style.setProperty("animation-name", "none", "important");
      paused.add(element);
    }
  }

  function restore(element: HTMLElement) {
    resume(element);
    if (
      bounded.delete(element) &&
      element.style.animationIterationCount === "1"
    ) {
      element.style.removeProperty("animation-iteration-count");
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (target instanceof HTMLElement && visible.has(target)) {
        visible.set(target, isIntersecting);
        sync(target);
      }
    }
  });

  function refresh() {
    for (const element of visible.keys()) {
      if (!root.contains(element) || !element.matches(INDICATOR)) {
        observer.unobserve(element);
        visible.delete(element);
        restore(element);
      }
    }
    for (const element of root.querySelectorAll<HTMLElement>(INDICATOR)) {
      if (visible.has(element)) continue;
      visible.set(element, false);
      // Even a single visible ping can keep the compositor busy at idle.
      if (!element.style.animationIterationCount) {
        element.style.setProperty(
          "animation-iteration-count",
          "1",
          "important"
        );
        bounded.add(element);
      }
      sync(element);
      observer.observe(element);
    }
  }

  const syncVisibility = () => visible.forEach((_, element) => sync(element));
  const mutations = new MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          record.type === "attributes" ||
          [...record.addedNodes, ...record.removedNodes].some(
            (node) => node instanceof Element
          )
      )
    ) {
      refresh();
    }
  });
  mutations.observe(root, {
    subtree: true,
    childList: true,
    attributeFilter: ["class"],
  });
  document.addEventListener("visibilitychange", syncVisibility);
  refresh();

  return () => {
    mutations.disconnect();
    observer.disconnect();
    document.removeEventListener("visibilitychange", syncVisibility);
    visible.forEach((_, element) => restore(element));
  };
}
