import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { HTMLAttributes, TouchEvent } from "react";

const COMMIT_DRAG_DISTANCE_PX = 44;
const COMMIT_DRAG_FLICK_DISTANCE_PX = 18;
const COMMIT_DRAG_FLICK_VELOCITY_PX_MS = 0.42;
const DISMISS_DRAG_SETTLE_MS = 150;
const MAX_DRAG_OFFSET_PX = 260;
const TABLET_MODAL_DESKTOP_QUERY = "(min-width: 768px)";

type DragTouchHandlers = Pick<
  HTMLAttributes<HTMLDivElement>,
  "onTouchStart" | "onTouchMove" | "onTouchEnd" | "onTouchCancel"
>;

type MobileDialogDragOptions = {
  readonly dismissible: boolean;
  readonly enableDragToClose?: boolean | undefined;
  readonly tabletModal?: boolean | undefined;
  readonly onClose: () => void;
  readonly onBeforeDragClose?: (() => boolean) | undefined;
  readonly onExpand?: (() => void) | undefined;
  readonly onAfterLeave?: (() => void) | undefined;
};

function shouldCommitDrag(releasedOffset: number, startedAt: number): boolean {
  const elapsed = Math.max(performance.now() - startedAt, 1);
  const velocity = releasedOffset / elapsed;

  return (
    releasedOffset >= COMMIT_DRAG_DISTANCE_PX ||
    (releasedOffset >= COMMIT_DRAG_FLICK_DISTANCE_PX &&
      velocity >= COMMIT_DRAG_FLICK_VELOCITY_PX_MS)
  );
}

function isCenteredTabletModal(tabletModal?: boolean): boolean {
  return (
    !!tabletModal &&
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia(TABLET_MODAL_DESKTOP_QUERY).matches
  );
}

function getDismissDragOffset(): number {
  return Math.max(
    globalThis.visualViewport?.height ?? 0,
    globalThis.innerHeight,
    MAX_DRAG_OFFSET_PX
  );
}

function useDragOffsetState() {
  const [dragOffset, setDragOffset] = useState(0);
  const dragOffsetRef = useRef(0);
  const dragFrameRef = useRef<number | null>(null);

  const cancelScheduledDragFrame = useCallback(() => {
    if (dragFrameRef.current === null) {
      return;
    }

    if (typeof globalThis.cancelAnimationFrame === "function") {
      globalThis.cancelAnimationFrame(dragFrameRef.current);
    }

    dragFrameRef.current = null;
  }, []);

  const scheduleDragOffsetUpdate = useCallback(() => {
    if (typeof globalThis.requestAnimationFrame !== "function") {
      setDragOffset(dragOffsetRef.current);
      return;
    }

    if (dragFrameRef.current !== null) {
      return;
    }

    dragFrameRef.current = globalThis.requestAnimationFrame(() => {
      dragFrameRef.current = null;
      setDragOffset(dragOffsetRef.current);
    });
  }, []);

  const setClampedDragOffset = useCallback(
    (offset: number, canExpand = false) => {
      const minOffset = canExpand ? -globalThis.innerHeight / 2 : 0;
      const clampedOffset = Math.min(
        Math.max(offset, minOffset),
        MAX_DRAG_OFFSET_PX
      );
      if (dragOffsetRef.current === clampedOffset) {
        return;
      }

      dragOffsetRef.current = clampedOffset;
      scheduleDragOffsetUpdate();
    },
    [scheduleDragOffsetUpdate]
  );

  const setImmediateDragOffset = useCallback((offset: number) => {
    dragOffsetRef.current = offset;
    setDragOffset(offset);
  }, []);
  const getCurrentDragOffset = useCallback(() => dragOffsetRef.current, []);

  return {
    cancelScheduledDragFrame,
    dragOffset,
    getCurrentDragOffset,
    setClampedDragOffset,
    setImmediateDragOffset,
  };
}

export function useMobileDialogDrag({
  dismissible,
  enableDragToClose,
  tabletModal,
  onClose,
  onBeforeDragClose,
  onExpand,
  onAfterLeave,
}: MobileDialogDragOptions) {
  const [isDragging, setIsDragging] = useState(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartedAtRef = useRef(0);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleDismissRef = useRef<(() => void) | null>(null);
  const {
    cancelScheduledDragFrame,
    dragOffset,
    getCurrentDragOffset,
    setClampedDragOffset,
    setImmediateDragOffset,
  } = useDragOffsetState();

  const canDragToClose = dismissible && (enableDragToClose ?? true);

  const cancelScheduledDismiss = useCallback(() => {
    if (dismissTimerRef.current === null) {
      return;
    }

    globalThis.clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = null;
  }, []);

  const handleClose = useCallback(() => {
    if (dismissible) {
      cancelScheduledDismiss();
      onClose();
    }
  }, [cancelScheduledDismiss, dismissible, onClose]);

  const resetDrag = useCallback(() => {
    cancelScheduledDragFrame();
    cancelScheduledDismiss();
    dragStartYRef.current = null;
    dragStartedAtRef.current = 0;
    setImmediateDragOffset(0);
    setIsDragging(false);
  }, [
    cancelScheduledDismiss,
    cancelScheduledDragFrame,
    setImmediateDragOffset,
  ]);

  useLayoutEffect(() => {
    settleDismissRef.current = () => {
      if (onBeforeDragClose?.() === false) {
        resetDrag();
        return;
      }
      handleClose();
    };
  }, [handleClose, onBeforeDragClose, resetDrag]);

  useEffect(() => {
    if (dismissible || dismissTimerRef.current === null) return;
    // Cancelling this external timer must also undo its animated gesture offset.
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-adjust-state-on-prop-change, react-you-might-not-need-an-effect/no-derived-state -- Revoking a scheduled external dismissal must cancel its timer and restore gesture state.
    resetDrag();
  }, [dismissible, resetDrag]);

  useEffect(
    () => () => {
      cancelScheduledDragFrame();
      cancelScheduledDismiss();
    },
    [cancelScheduledDismiss, cancelScheduledDragFrame]
  );

  const handleDragStart = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      if (dismissTimerRef.current !== null) return;
      if (event.touches.length !== 1) {
        resetDrag();
        return;
      }
      const touch = event.touches[0];
      if (
        !touch ||
        !canDragToClose ||
        isCenteredTabletModal(tabletModal) ||
        !(event.target instanceof Element) ||
        !event.currentTarget.contains(event.target) ||
        event.target.closest(
          'a, button:not([data-mobile-dialog-resize-handle]), input, select, textarea, [contenteditable], [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])'
        )
      ) {
        return;
      }

      dragStartXRef.current = touch.clientX;
      dragStartYRef.current = touch.clientY;
      dragStartedAtRef.current = performance.now();
      setIsDragging(true);
      setClampedDragOffset(0);
    },
    [canDragToClose, resetDrag, setClampedDragOffset, tabletModal]
  );

  const handleDragMove = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      const touch = event.touches[0];
      if (!touch || !canDragToClose || dragStartYRef.current === null) {
        return;
      }

      const nextOffset = touch.clientY - dragStartYRef.current;
      const horizontalOffset = Math.abs(touch.clientX - dragStartXRef.current);
      if (
        event.touches.length !== 1 ||
        horizontalOffset > Math.abs(nextOffset)
      ) {
        resetDrag();
        return;
      }

      // The header owns vertical touch gestures through touch-action. Content
      // below it keeps normal scrolling, including when already scrolled down.
      setClampedDragOffset(nextOffset, Boolean(onExpand));
    },
    [canDragToClose, onExpand, resetDrag, setClampedDragOffset]
  );

  const handleDragEnd = useCallback(() => {
    if (dismissTimerRef.current !== null) return;
    if (!canDragToClose || dragStartYRef.current === null) {
      resetDrag();
      return;
    }

    const releasedOffset = getCurrentDragOffset();
    const startedAt = dragStartedAtRef.current;
    dragStartYRef.current = null;
    dragStartedAtRef.current = 0;
    cancelScheduledDragFrame();

    if (
      releasedOffset < 0 &&
      onExpand &&
      shouldCommitDrag(-releasedOffset, startedAt)
    ) {
      onExpand();
      resetDrag();
      return;
    }

    if (shouldCommitDrag(releasedOffset, startedAt)) {
      if (onBeforeDragClose?.() === false) {
        resetDrag();
        return;
      }
      setImmediateDragOffset(getDismissDragOffset());
      setIsDragging(false);
      dismissTimerRef.current = globalThis.setTimeout(() => {
        dismissTimerRef.current = null;
        settleDismissRef.current?.();
      }, DISMISS_DRAG_SETTLE_MS);
      return;
    }

    setImmediateDragOffset(0);
    setIsDragging(false);
  }, [
    canDragToClose,
    cancelScheduledDragFrame,
    getCurrentDragOffset,
    onBeforeDragClose,
    onExpand,
    resetDrag,
    setImmediateDragOffset,
  ]);

  const handleAfterLeave = useCallback(() => {
    resetDrag();
    onAfterLeave?.();
  }, [onAfterLeave, resetDrag]);

  const handleDragCancel = useCallback(() => {
    if (dismissTimerRef.current === null) resetDrag();
  }, [resetDrag]);

  let dragTouchHandlers: DragTouchHandlers = {
    onTouchCancel: handleDragCancel,
  };
  if (canDragToClose) {
    dragTouchHandlers = {
      onTouchStart: handleDragStart,
      onTouchMove: handleDragMove,
      onTouchEnd: handleDragEnd,
      onTouchCancel: handleDragCancel,
    };
  }

  return {
    canDragToClose,
    dragOffset,
    dragTouchHandlers,
    handleAfterLeave,
    handleClose,
    isDragging,
  };
}
