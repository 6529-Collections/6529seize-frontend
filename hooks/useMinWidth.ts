"use client";

import { useMediaQuery } from "@/hooks/useMediaQuery";

/**
 * True when the viewport is at least `width` CSS pixels wide. Uses one
 * `matchMedia` listener, so rendering never reads layout. False on the server
 * and while hydrating.
 */
export function useMinWidth(width: number): boolean {
  return useMediaQuery(`(min-width: ${width}px)`);
}
