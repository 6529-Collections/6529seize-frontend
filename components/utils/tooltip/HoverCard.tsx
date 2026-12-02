"use client";

import type { CSSProperties, RefObject } from "react";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { CUSTOM_TOOLTIP_CLOSE_ALL_EVENT } from "@/helpers/tooltip.helpers";
import styles from "./CustomTooltip.module.css";
import {
  calculateTooltipLayout,
  getTooltipWindow,
  joinTooltipClassNames,
  measureTooltipSize,
  resolveTooltipTriggerElement,
  type ResolvedTooltipPlacement,
  type TooltipCoordinates,
  type TooltipPlacement,
  type TooltipAlignment,
} from "./tooltipPositioning";
import { useTooltipReposition } from "./useTooltipReposition";
import { getHoverCardTabExitTarget } from "./hoverCardFocus";

// Match the positioning helper's 8px viewport inset on each side.
const PROFILE_CONTENT_CLASSES =
  "tw-relative tw-box-border tw-max-w-[calc(100vw-16px)] tw-select-none tw-overflow-hidden tw-rounded-xl tw-bg-iron-950 tw-p-4 tw-text-sm tw-font-normal tw-leading-normal tw-text-white tw-shadow-[0_0_18px_rgba(255,255,255,0.09),0_18px_42px_rgba(0,0,0,0.68)] tw-ring-1 tw-ring-inset tw-ring-white/[0.06] tw-antialiased tw-[text-rendering:optimizeLegibility] [@media(max-width:768px)]:tw-px-3.5 [@media(max-width:768px)]:tw-py-2.5 [@media(max-width:768px)]:tw-text-[13px] contrast-more:tw-border-2 contrast-more:tw-border-solid contrast-more:tw-border-white contrast-more:tw-bg-black";

interface HoverCardProps {
  readonly children: React.ReactElement;
  readonly content: React.ReactNode;
  readonly ariaLabel: string;
  readonly placement?: TooltipPlacement | undefined;
  readonly alignment?: TooltipAlignment | undefined;
  readonly delayShow?: number | undefined;
  readonly delayHide?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly offset?: number | undefined;
  readonly hoverTransitionDelay?: number | undefined;
  readonly openOnClick?: boolean | undefined;
  readonly focusOnKeyboardActivation?: boolean | undefined;
  readonly closeOnContentClick?: boolean | undefined;
  readonly stopClickPropagation?: boolean | undefined;
  readonly triggerDisplay?: CSSProperties["display"] | undefined;
  readonly contentStyle?: CSSProperties | undefined;
  readonly variant?: "profile" | undefined;
}
/**
 * Show nonmodal details on hover or explicit activation. Disclosure triggers
 * can opt into Enter/Space card focus without intercepting navigation triggers.
 * Dismissal returns focus when it was inside the card.
 */
export default function HoverCard({
  children,
  content,
  ariaLabel,
  placement = "top",
  alignment = "center",
  delayShow = 700,
  delayHide = 0,
  disabled = false,
  offset = 8,
  hoverTransitionDelay = 150,
  openOnClick = false,
  focusOnKeyboardActivation = false,
  closeOnContentClick = false,
  stopClickPropagation = false,
  triggerDisplay = "contents",
  contentStyle,
  variant,
}: HoverCardProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState<TooltipCoordinates>({ x: 0, y: 0 });
  const [arrowPosition, setArrowPosition] = useState<TooltipCoordinates>({
    x: 0,
    y: 0,
  });
  const [actualPlacement, setActualPlacement] =
    useState<ResolvedTooltipPlacement>(
      placement === "auto" ? "bottom" : placement
    );

  const triggerBoundaryRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const focusCardOnOpenRef = useRef(false);
  const childObserverRef: RefObject<ResizeObserver | null> = useRef(null);
  const cardObserverRef: RefObject<ResizeObserver | null> = useRef(null);
  const isPointerOverCardRef = useRef(false);
  const isFocusWithinCardRef = useRef(false);

  const resolveTriggerNode = useCallback(() => {
    const nextTriggerNode = resolveTooltipTriggerElement(
      triggerBoundaryRef.current
    );
    triggerRef.current = nextTriggerNode;
    return nextTriggerNode;
  }, []);

  const calculatePosition = useCallback(() => {
    const triggerNode = triggerRef.current ?? resolveTriggerNode();
    if (!triggerNode || !cardRef.current) return;
    if (getTooltipWindow() === null) return;

    const layout = calculateTooltipLayout({
      childRect: triggerNode.getBoundingClientRect(),
      tooltipRect: measureTooltipSize(cardRef.current),
      placement,
      offset,
      alignment,
    });

    setPosition(layout.position);
    setArrowPosition(layout.arrowPosition);
    setActualPlacement(layout.placement);
  }, [alignment, offset, placement, resolveTriggerNode]);

  const cancelShowTimer = useCallback(() => {
    if (showTimer.current !== undefined) {
      clearTimeout(showTimer.current);
      showTimer.current = undefined;
    }
  }, []);

  const cancelHideTimer = useCallback(() => {
    if (hideTimer.current !== undefined) {
      clearTimeout(hideTimer.current);
      hideTimer.current = undefined;
    }
  }, []);

  const resetCardInteractionState = useCallback(() => {
    cancelShowTimer();
    cancelHideTimer();
    isPointerOverCardRef.current = false;
    isFocusWithinCardRef.current = false;
    focusCardOnOpenRef.current = false;
  }, [cancelHideTimer, cancelShowTimer]);

  const show = useCallback(() => {
    if (disabled) return;
    resetCardInteractionState();
    showTimer.current = setTimeout(() => {
      setIsVisible(true);
    }, delayShow);
  }, [delayShow, disabled, resetCardInteractionState]);

  const showImmediately = useCallback(
    ({ focusCard = false }: { focusCard?: boolean } = {}) => {
      if (disabled) return;
      resetCardInteractionState();
      focusCardOnOpenRef.current = focusCard;
      setIsVisible(true);
      if (focusCard) {
        cardRef.current?.focus();
      }
    },
    [disabled, resetCardInteractionState]
  );

  const hide = useCallback(() => {
    cancelShowTimer();
    cancelHideTimer();
    if (isPointerOverCardRef.current || isFocusWithinCardRef.current) {
      return;
    }

    hideTimer.current = setTimeout(
      () => setIsVisible(false),
      delayHide + hoverTransitionDelay
    );
  }, [cancelHideTimer, cancelShowTimer, delayHide, hoverTransitionDelay]);

  const closeCardImmediately = useCallback(() => {
    const restoreTriggerFocus = cardRef.current?.contains(
      document.activeElement
    );
    resetCardInteractionState();
    setIsVisible(false);
    if (restoreTriggerFocus) {
      triggerRef.current?.focus();
      cancelShowTimer();
    }
  }, [cancelShowTimer, resetCardInteractionState]);

  const handleTriggerMouseEnter = useCallback(() => {
    resolveTriggerNode();
    show();
  }, [resolveTriggerNode, show]);

  const handleTriggerMouseLeave = useCallback(() => {
    hide();
  }, [hide]);

  const handleTriggerFocus = useCallback(() => {
    resolveTriggerNode();
    show();
  }, [resolveTriggerNode, show]);

  const handleTriggerBlur = useCallback(
    (event: React.FocusEvent<HTMLSpanElement>) => {
      const nextTarget = event.relatedTarget as Node | null;
      if (
        cardRef.current?.contains(nextTarget) ||
        triggerBoundaryRef.current?.contains(nextTarget)
      ) {
        return;
      }

      hide();
    },
    [hide]
  );

  const handleTriggerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLSpanElement>) => {
      if (event.defaultPrevented) {
        return;
      }

      if (event.key === "Escape" && isVisible) {
        event.preventDefault();
        event.stopPropagation();
        closeCardImmediately();
        return;
      }

      if (
        event.key === "ArrowDown" ||
        (event.key === "Tab" &&
          !event.shiftKey &&
          isVisible &&
          focusOnKeyboardActivation) ||
        (openOnClick &&
          focusOnKeyboardActivation &&
          (event.key === "Enter" || event.key === " "))
      ) {
        event.preventDefault();
        resolveTriggerNode();
        showImmediately({ focusCard: true });
      }
    },
    [
      closeCardImmediately,
      focusOnKeyboardActivation,
      isVisible,
      openOnClick,
      resolveTriggerNode,
      showImmediately,
    ]
  );

  const handleTriggerClick = useCallback(
    (event: React.MouseEvent<HTMLSpanElement>) => {
      if (stopClickPropagation) {
        event.stopPropagation();
      }

      if (!openOnClick || event.defaultPrevented) {
        return;
      }

      resolveTriggerNode();

      if (isVisible) {
        closeCardImmediately();
        return;
      }

      showImmediately();
    },
    [
      closeCardImmediately,
      isVisible,
      openOnClick,
      resolveTriggerNode,
      showImmediately,
      stopClickPropagation,
    ]
  );

  const handleCardMouseEnter = useCallback(() => {
    isPointerOverCardRef.current = true;
    cancelHideTimer();
  }, [cancelHideTimer]);

  const handleCardMouseLeave = useCallback(() => {
    isPointerOverCardRef.current = false;
    hide();
  }, [hide]);

  const handleCardFocus = useCallback(() => {
    isFocusWithinCardRef.current = true;
    cancelHideTimer();
  }, [cancelHideTimer]);

  const handleCardKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const card = cardRef.current;
      const trigger = triggerRef.current;
      if (!card || !trigger || !card.contains(event.target as Node | null)) {
        return;
      }
      const target = getHoverCardTabExitTarget({
        card,
        trigger,
        shiftKey: event.shiftKey,
      });
      if (!target) return;
      event.preventDefault();
      closeCardImmediately();
      target.focus();
      cancelShowTimer();
    },
    [cancelShowTimer, closeCardImmediately]
  );

  const handleCardBlur = useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      const nextTarget = event.relatedTarget as Node | null;
      if (
        cardRef.current?.contains(nextTarget) ||
        triggerBoundaryRef.current?.contains(nextTarget)
      ) {
        return;
      }

      isFocusWithinCardRef.current = false;
      hide();
    },
    [hide]
  );

  const syncCardRef = useCallback((node: HTMLDivElement | null) => {
    cardRef.current = node;
    if (!node || !focusCardOnOpenRef.current) {
      return;
    }

    focusCardOnOpenRef.current = false;
    node.focus();
  }, []);

  if (disabled && isVisible) {
    setIsVisible(false);
  }

  useLayoutEffect(() => {
    if (!isVisible) return;

    const frame = requestAnimationFrame(() => {
      calculatePosition();
    });

    return () => cancelAnimationFrame(frame);
  }, [calculatePosition, isVisible]);

  useEffect(() => {
    if (!isVisible) return;
    if (!cardRef.current) return;
    if (getTooltipWindow() === null) return;

    if (typeof ResizeObserver === "undefined") {
      calculatePosition();
      return;
    }

    const observer = new ResizeObserver(() => {
      calculatePosition();
    });

    cardObserverRef.current = observer;
    observer.observe(cardRef.current);

    return () => {
      observer.disconnect();
      cardObserverRef.current = null;
    };
  }, [calculatePosition, isVisible]);

  useEffect(() => {
    if (!isVisible) return;
    if (getTooltipWindow() === null) return;

    const triggerNode = triggerRef.current ?? resolveTriggerNode();
    if (!triggerNode) return;

    if (typeof ResizeObserver === "undefined") {
      calculatePosition();
      return;
    }

    const observer = new ResizeObserver(() => {
      calculatePosition();
    });

    childObserverRef.current = observer;
    observer.observe(triggerNode);

    return () => {
      observer.disconnect();
      childObserverRef.current = null;
    };
  }, [calculatePosition, isVisible, resolveTriggerNode]);

  useEffect(() => {
    if (!isVisible || (!closeOnContentClick && !stopClickPropagation)) {
      return undefined;
    }

    const card = cardRef.current;
    if (card === null) {
      return undefined;
    }

    const handleCardClick = (event: MouseEvent) => {
      if (stopClickPropagation) {
        event.stopPropagation();
      }

      if (closeOnContentClick) {
        closeCardImmediately();
      }
    };

    card.addEventListener("click", handleCardClick);
    return () => {
      card.removeEventListener("click", handleCardClick);
    };
  }, [
    closeCardImmediately,
    closeOnContentClick,
    isVisible,
    stopClickPropagation,
  ]);

  useTooltipReposition(isVisible, calculatePosition);

  useEffect(() => {
    if (!isVisible) return;

    const handleKeyDown = (event: KeyboardEvent) => handleCardKeyDown(event);
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeCardImmediately();
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }

      if (
        triggerBoundaryRef.current?.contains(target) ||
        cardRef.current?.contains(target)
      ) {
        return;
      }

      closeCardImmediately();
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keydown", handleEscape, true);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, {
      passive: true,
    });

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("keydown", handleEscape, true);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [closeCardImmediately, handleCardKeyDown, isVisible]);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleCloseAll = () => {
      closeCardImmediately();
    };

    document.addEventListener(CUSTOM_TOOLTIP_CLOSE_ALL_EVENT, handleCloseAll);

    return () => {
      document.removeEventListener(
        CUSTOM_TOOLTIP_CLOSE_ALL_EVENT,
        handleCloseAll
      );
    };
  }, [closeCardImmediately]);

  useEffect(() => {
    if (!disabled) {
      return;
    }

    resetCardInteractionState();
  }, [disabled, resetCardInteractionState]);

  useEffect(() => {
    return () => {
      resetCardInteractionState();
      childObserverRef.current?.disconnect();
      cardObserverRef.current?.disconnect();
    };
  }, [resetCardInteractionState]);

  return (
    <>
      <span
        ref={triggerBoundaryRef}
        role="presentation"
        style={{ display: triggerDisplay }}
        onMouseEnter={handleTriggerMouseEnter}
        onMouseLeave={handleTriggerMouseLeave}
        onFocus={handleTriggerFocus}
        onBlur={handleTriggerBlur}
        onKeyDown={handleTriggerKeyDown}
        onClick={handleTriggerClick}
      >
        {children}
      </span>
      {isVisible && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={syncCardRef}
              role="dialog"
              aria-label={ariaLabel}
              aria-modal="false"
              tabIndex={-1}
              className={joinTooltipClassNames(
                styles["tooltip"],
                styles["hoverCard"],
                styles["tooltip--" + actualPlacement],
                "focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
              )}
              style={{
                position: "fixed",
                left: `${position.x}px`,
                top: `${position.y}px`,
                zIndex: 999999,
                pointerEvents: "auto",
              }}
              onMouseEnter={handleCardMouseEnter}
              onMouseLeave={handleCardMouseLeave}
              onFocus={handleCardFocus}
              onBlur={handleCardBlur}
            >
              <div
                className={
                  variant === "profile"
                    ? PROFILE_CONTENT_CLASSES
                    : joinTooltipClassNames(
                        styles["tooltipContent"],
                        "tw-overflow-hidden tw-rounded-xl"
                      )
                }
                style={contentStyle}
              >
                {content}
              </div>
              <div
                className={joinTooltipClassNames(
                  styles["tooltipArrow"],
                  styles["tooltipArrow--" + actualPlacement]
                )}
                style={{
                  ...((actualPlacement === "top" ||
                    actualPlacement === "bottom") && {
                    left: `${arrowPosition.x}px`,
                    transform: "translateX(-50%)",
                  }),
                  ...((actualPlacement === "left" ||
                    actualPlacement === "right") && {
                    top: `${arrowPosition.y}px`,
                    transform: "translateY(-50%)",
                  }),
                }}
              />
            </div>,
            document.body
          )
        : null}
    </>
  );
}
