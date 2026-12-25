import type { VolumeType } from "@/entities/INFT";
import type { MemesSort } from "@/types/enums";
import { useEffect, useRef } from "react";

const KEYBOARD_SORT = "button[aria-pressed]:focus-visible";

function revealSort(scroller: HTMLDivElement, button: HTMLButtonElement) {
  if (scroller.scrollWidth <= scroller.clientWidth) return;

  // The edge fades give way to the 2px outline and 2px offset on keyboard focus.
  const focused = button.matches(KEYBOARD_SORT);
  const strip = scroller.getBoundingClientRect();
  const option = button.getBoundingClientRect();
  const left = strip.left + (focused ? 4 : 12);
  const right = strip.right - (focused ? 4 : 28);

  // Physical deltas work in both directions. Only move the horizontal strip.
  if (option.left < left) {
    scroller.scrollLeft += option.left - left;
  } else if (option.right > right) {
    scroller.scrollLeft += option.right - right;
  }
}

export default function useMemesSortVisibility(
  sort: MemesSort,
  volumeType: VolumeType
) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) return;

    const keepVisible = () => {
      const button =
        scroller.querySelector<HTMLButtonElement>(KEYBOARD_SORT) ??
        scroller.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (button) revealSort(scroller, button);
    };
    const onFocus = ({ target }: FocusEvent) => {
      if (
        target instanceof HTMLButtonElement &&
        scroller.contains(target) &&
        target.matches(KEYBOARD_SORT)
      ) {
        revealSort(scroller, target);
      }
    };

    keepVisible();
    const observer = new ResizeObserver(keepVisible);
    observer.observe(scroller);
    scroller.addEventListener("focusin", onFocus);
    return () => {
      scroller.removeEventListener("focusin", onFocus);
      observer.disconnect();
    };
  }, [sort, volumeType]);

  return ref;
}
