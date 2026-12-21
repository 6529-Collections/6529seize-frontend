"use client";

import type { MouseEvent, TouchEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_SWIPE_THRESHOLD = 25;

interface UseSwipeDismissArgs {
  readonly onDismiss: () => void;
  readonly threshold?: number | undefined;
}

interface SwipeDismissHandlers {
  readonly onTouchStart: (e: TouchEvent) => void;
  readonly onTouchMove: (e: TouchEvent) => void;
  readonly onTouchEnd: (e: TouchEvent) => void;
  readonly onTouchCancel: () => void;
  readonly onMouseDown: (e: MouseEvent) => void;
  readonly onMouseMove: (e: MouseEvent) => void;
  readonly onMouseUp: () => void;
  readonly onMouseLeave: () => void;
}

interface UseSwipeDismissResult {
  readonly swipeOffset: number;
  readonly swipeOpacity: number;
  readonly consumeSuppressClick: () => boolean;
  readonly handlers: SwipeDismissHandlers;
}

export function useSwipeDismiss({
  onDismiss,
  threshold = DEFAULT_SWIPE_THRESHOLD,
}: UseSwipeDismissArgs): UseSwipeDismissResult {
  const [swipeOffset, setSwipeOffset] = useState(0);
  const swipeOffsetRef = useRef(0);
  const touchStartXRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const suppressClickRef = useRef(false);

  const consumeSuppressClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return true;
    }
    return false;
  }, []);

  const resetSwipe = useCallback(function cancelSwipe() {
    document.removeEventListener("touchstart", cancelSwipe, true);
    swipeOffsetRef.current = 0;
    setSwipeOffset(0);
    touchStartXRef.current = null;
    isDraggingRef.current = false;
  }, []);

  useEffect(
    () => () => document.removeEventListener("touchstart", resetSwipe, true),
    [resetSwipe]
  );

  const maybeDismiss = useCallback(() => {
    if (swipeOffsetRef.current >= threshold) {
      suppressClickRef.current = true;
      onDismiss();
    }
  }, [onDismiss, threshold]);

  const handleTouchStart = useCallback(
    (e: TouchEvent) => {
      resetSwipe();
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch) return;
      touchStartXRef.current = touch.clientX;
      // A second finger can land outside the jump button.
      document.addEventListener("touchstart", resetSwipe, true);
    },
    [resetSwipe]
  );

  const handleTouchMove = useCallback(
    (e: TouchEvent) => {
      if (touchStartXRef.current === null) return;
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch) {
        resetSwipe();
        return;
      }
      const deltaX = Math.max(0, touch.clientX - touchStartXRef.current);
      swipeOffsetRef.current = deltaX;
      setSwipeOffset(deltaX);
    },
    [resetSwipe]
  );

  const handleTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length === 0) maybeDismiss();
      resetSwipe();
    },
    [maybeDismiss, resetSwipe]
  );

  const handleMouseDown = useCallback((e: MouseEvent) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    touchStartXRef.current = e.clientX;
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDraggingRef.current || touchStartXRef.current === null) return;
    const deltaX = Math.max(0, e.clientX - touchStartXRef.current);
    swipeOffsetRef.current = deltaX;
    setSwipeOffset(deltaX);
  }, []);

  const handleMouseUp = useCallback(() => {
    if (!isDraggingRef.current) return;
    maybeDismiss();
    resetSwipe();
  }, [maybeDismiss, resetSwipe]);

  const handleMouseLeave = useCallback(() => {
    if (isDraggingRef.current) resetSwipe();
  }, [resetSwipe]);

  return {
    swipeOffset,
    swipeOpacity: Math.max(0, 1 - swipeOffset / threshold),
    consumeSuppressClick,
    handlers: {
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: resetSwipe,
      onMouseDown: handleMouseDown,
      onMouseMove: handleMouseMove,
      onMouseUp: handleMouseUp,
      onMouseLeave: handleMouseLeave,
    },
  };
}
