const TAB_STOP_SELECTOR =
  "a[href],area[href],button,input,select,textarea,summary,iframe,object,audio[controls],video[controls],[tabindex],[contenteditable='true']";

/** Find visible tab stops in browser order, including positive tabindex values. */
export function getTabStops(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(TAB_STOP_SELECTOR))
    .filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        !element.closest("[hidden], [inert], [aria-hidden='true']") &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== "hidden"
    )
    .sort((left, right) => {
      const leftOrder = left.tabIndex || Number.MAX_SAFE_INTEGER;
      const rightOrder = right.tabIndex || Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    });
}
