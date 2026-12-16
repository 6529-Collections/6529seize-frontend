"use client";

import { useEffect, useRef, type RefObject } from "react";

/** The outline a target that isn't a control shows once it takes focus. */
export const FOCUS_TARGET_CLASS =
  "focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";

type Targets = readonly RefObject<HTMLElement | null>[];

/**
 * Keeps keyboard focus in a block whose focused control can leave the page,
 * such as "Try again" once a read again succeeds. Call the returned function
 * from each such control's focus handler, with the control and the elements
 * that take focus in its place, in order. When the control that last had
 * focus is gone and focus fell to the page's body with it, the first of them
 * still on the page takes focus, so it doesn't stay on the body, or leave a
 * dialog. When the person moved focus elsewhere, it stays there. A focus or
 * a press outside the control while it is still on the page forgets it.
 */
export function useFocusFallback(): (
  control: HTMLElement,
  targets: Targets
) => void {
  const last = useRef<{
    readonly control: HTMLElement;
    readonly targets: Targets;
  } | null>(null);
  useEffect(() => {
    const held = last.current;
    if (held === null || held.control.isConnected) {
      return;
    }
    last.current = null;
    const active = document.activeElement;
    if (active !== null && active !== document.body) {
      return;
    }
    held.targets
      .find((target) => target.current?.isConnected === true)
      ?.current?.focus();
  });
  useEffect(() => {
    // Focus or a press elsewhere while the control is still on the page is
    // the person moving on: the control going later moves nothing.
    const forget = (event: Event) => {
      const held = last.current;
      if (
        held?.control.isConnected === true &&
        !(event.target instanceof Node && held.control.contains(event.target))
      ) {
        last.current = null;
      }
    };
    document.addEventListener("focusin", forget);
    document.addEventListener("pointerdown", forget);
    return () => {
      document.removeEventListener("focusin", forget);
      document.removeEventListener("pointerdown", forget);
    };
  }, []);
  return (control, targets) => {
    last.current = { control, targets };
  };
}
