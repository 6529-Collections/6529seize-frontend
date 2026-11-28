import { useCallback, useState } from "react";
import { flushSync } from "react-dom";

/**
 * The height of the element given the returned ref, 0 while none is
 * attached. A ResizeObserver keeps it current, and a change reaches React
 * before the next paint, so whatever is sized from it never jumps.
 */
export function useElementHeight(): readonly [
  (element: HTMLElement | null) => (() => void) | undefined,
  number,
] {
  const [height, setHeight] = useState(0);
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return undefined;
    setHeight(element.offsetHeight);
    if (typeof ResizeObserver === "undefined") {
      return () => setHeight(0);
    }
    const observer = new ResizeObserver(() =>
      flushSync(() => setHeight(element.offsetHeight))
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      setHeight(0);
    };
  }, []);
  return [ref, height] as const;
}
