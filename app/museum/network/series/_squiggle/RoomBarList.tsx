"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SCROLL_AREA } from "@/components/museum/catalogue/styles";

/**
 * The room bar's list of pills. From lg up the pills wrap, so all ten show
 * and nothing scrolls. Below lg the row scrolls sideways: on arrival the
 * current room's pill is moved to the middle of the row (at once, so reduced
 * motion gets the same), and a fade at either edge shows while more pills
 * lie beyond it, so a pill cut at the edge never ends in a hard line.
 */
export function RoomBarList({
  current,
  children,
}: Readonly<{
  /** The current room's address, so a new room centres its own pill. */
  current: string;
  children: ReactNode;
}>) {
  const list = useRef<HTMLOListElement>(null);
  const fadeRight = useRef<HTMLSpanElement>(null);
  const fadeLeft = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = list.current;
    if (element === null) return undefined;
    const item = element
      .querySelector("[aria-current='page']")
      ?.closest<HTMLElement>("li");
    if (item !== null && item !== undefined) {
      // Scrolls the row only: scrollIntoView would also move the window
      // when a visitor comes back to a room they had scrolled down.
      element.scrollTo({
        left: item.offsetLeft - (element.clientWidth - item.offsetWidth) / 2,
        behavior: "instant",
      });
    }
    // The fades are set on the elements themselves: they follow the row's
    // scroll, which React does not render from.
    const update = () => {
      const after =
        element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      const before = element.scrollLeft > 1;
      if (fadeRight.current !== null) {
        fadeRight.current.style.opacity = after ? "1" : "0";
      }
      if (fadeLeft.current !== null) {
        fadeLeft.current.style.opacity = before ? "1" : "0";
      }
    };
    element.addEventListener("scroll", update, { passive: true });
    // Also reports the first size, so the fade is right from the start.
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [current]);

  return (
    <div className="tw-relative tw-min-w-0">
      {/* Relative, so the room numbers' screen-reader labels (absolutely
          positioned) are clipped by this scroller instead of widening the
          page. */}
      <ol
        ref={list}
        className={`tw-relative tw-m-0 tw-flex tw-list-none tw-gap-2 tw-overflow-x-auto tw-p-0 tw-pb-1 lg:tw-flex-wrap lg:tw-overflow-x-visible lg:tw-pb-0 ${SCROLL_AREA}`}
      >
        {children}
      </ol>
      <span
        ref={fadeLeft}
        aria-hidden="true"
        className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-left-0 tw-w-12 tw-bg-gradient-to-r tw-from-black tw-to-transparent tw-opacity-0 lg:tw-hidden"
      />
      <span
        ref={fadeRight}
        aria-hidden="true"
        className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-0 tw-w-12 tw-bg-gradient-to-l tw-from-black tw-to-transparent lg:tw-hidden"
      />
    </div>
  );
}
