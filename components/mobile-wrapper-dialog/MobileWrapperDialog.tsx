import useCapacitor from "@/hooks/useCapacitor";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { Dialog, DialogPanel, TransitionChild } from "@headlessui/react";
import clsx from "clsx";
import { getMobileDialogContentClassNames } from "./mobileWrapperDialogContent";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";
import MobileWrapperDialogCloseButton from "./MobileWrapperDialogCloseButton";
import MobileWrapperDialogHeader from "./MobileWrapperDialogHeader";
import { useMobileDialogBrowserViewport } from "./useMobileDialogBrowserViewport";
import { useMobileDialogDrag } from "./useMobileDialogDrag";
import {
  getMobileDialogContainerStyle,
  getMobileDialogSurfaceStyle,
} from "./mobileDialogSizing";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { useLayoutViewportLock } from "@/components/brain/my-stream/layout/LayoutContext";
import { observeFocusedField } from "@/helpers/focused-field-visibility";

type MobileWrapperDialogProps = {
  readonly id?: string | undefined;
  readonly className?: string | undefined;
  readonly title?: string | undefined;
  readonly eyebrow?: string | undefined;
  readonly subtitle?: string | undefined;
  readonly ariaLabel?: string | undefined;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onBack?: (() => void) | undefined;
  readonly onEscape?: (() => void) | undefined;
  readonly onBeforeLeave?: (() => void) | undefined;
  readonly onAfterLeave?: (() => void) | undefined;
  readonly children: ReactNode;
  /** Actions outside the scrolling content, including above a mobile keyboard. */
  readonly footer?: ReactNode;
  readonly noPadding?: boolean | undefined;
  readonly tall?: boolean | undefined;
  readonly fixedHeight?: boolean | undefined;
  /** Start at half height and let the header grip expand to the usable viewport. */
  readonly expandableHeight?: boolean | undefined;
  /** Let an opted-in child own the dialog's single scrolling content area. */
  readonly scrollableContent?: boolean | undefined;
  /** Also fit the software keyboard viewport in mobile browsers. */
  readonly fitVisualViewport?: boolean | undefined;
  /** Action-only sheets enter at their final position while the keyboard closes. */
  readonly avoidKeyboard?: boolean | undefined;
  /** Coordinate an opted-in sheet with its surrounding keyboard motion. */
  readonly keyboardTransitionEasing?: string | undefined;
  readonly tabletModal?: boolean | undefined;
  /** Center the dialog at every viewport width and scroll its content when needed. */
  readonly centered?: boolean | undefined;
  /** Keep opt-in desktop dialogs anchored while their content grows. */
  readonly desktopAlign?: "center" | "top" | undefined;
  readonly desktopTopOffset?: number | undefined;
  readonly showScrollbar?: boolean | undefined;
  readonly allowOverflow?: boolean | undefined;
  readonly maxWidthClass?: string | undefined;
  readonly zIndexClassName?: string | undefined;
  readonly headerClassName?: string | undefined;
  readonly headerVariant?: "default" | "minimal" | undefined;
  readonly titleActions?: ReactNode;
  readonly headerActions?: ReactNode;
  readonly mobileCloseButtonClassName?: string | undefined;
  readonly showDragHandle?: boolean | undefined;
  readonly enableDragToClose?: boolean | undefined;
  /** Return false to restore the sheet after a swipe that needs confirmation. */
  readonly onBeforeDragClose?: (() => boolean) | undefined;
  /**
   * Defaults to the shared in-sheet header close button. Disable only for an
   * intentional full-bleed surface that requires the shared floating control.
   */
  readonly showHeaderCloseButton?: boolean | undefined;
  readonly showCloseButton?: boolean | undefined;
  readonly showHeaderDivider?: boolean | undefined;
  readonly headerCloseButtonClassName?: string | undefined;
  readonly surfaceClassName?: string | undefined;
  readonly titleClassName?: string | undefined;
  readonly focusTitleOnOpen?: boolean | undefined;
  readonly initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  readonly backLabel?: string | undefined;
  readonly closeLabel?: string | undefined;
  /** Allow the dialog's backdrop to receive clicks outside its panel. */
  readonly closeOnBackdropClick?: boolean | undefined;
  readonly dismissible?: boolean | undefined;
  /** Keep header geometry while disabling dismissal during an async action. */
  readonly busy?: boolean | undefined;
  /** Keep focus available when Escape opens a confirmation instead of closing. */
  readonly preserveFocusOnEscape?: boolean | undefined;
  readonly hideOnDesktopHover?: boolean | undefined;
  /** Preserve an in-progress review while the dialog is closed. */
  readonly keepMounted?: boolean | undefined;
};

/** Retained children do not trigger Headless UI's unmount focus restoration. */
export function useRetainedDialogFocus(
  enabled: boolean,
  open: boolean,
  dialog: RefObject<HTMLDivElement | null>
) {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (!enabled) return;
    const previouslyOpen = wasOpen.current;
    wasOpen.current = open;
    if (open && !previouslyOpen) {
      const active = document.activeElement;
      // Headless UI schedules initial focus in a microtask, after layout effects.
      if (active instanceof HTMLElement && !dialog.current?.contains(active))
        opener.current = active;
      return;
    }
    if (open || !previouslyOpen) return;
    const frame = globalThis.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== document.body && !dialog.current?.contains(active)) return;
      const anotherModal = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="dialog"][aria-modal="true"]'
        )
      ).some(
        (element) =>
          element !== dialog.current &&
          !element.closest("[hidden]") &&
          globalThis.getComputedStyle(element).display !== "none"
      );
      if (!anotherModal && opener.current?.isConnected)
        opener.current.focus({ preventScroll: true });
    });
    return () => globalThis.cancelAnimationFrame(frame);
  }, [dialog, enabled, open]);
}

function getSlideTransition(
  tabletModal: boolean | undefined,
  centered: boolean
) {
  const offscreen = centered
    ? "tw-translate-y-4 tw-opacity-0 motion-reduce:tw-translate-y-0 motion-reduce:tw-opacity-100"
    : clsx(
        "tw-translate-y-full motion-reduce:tw-translate-y-0 motion-reduce:tw-opacity-100",
        tabletModal && "md:tw-translate-y-4 md:tw-opacity-0"
      );
  const onscreen = clsx(
    "tw-translate-y-0",
    centered && "tw-opacity-100",
    tabletModal && "md:tw-opacity-100"
  );
  return {
    enter:
      "tw-transform tw-transition-[transform,opacity] tw-duration-300 tw-ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:tw-transform-none motion-reduce:tw-transition-none",
    enterFrom: offscreen,
    enterTo: onscreen,
    leave:
      "tw-transform tw-transition-[transform,opacity] tw-duration-150 tw-ease-in motion-reduce:tw-transform-none motion-reduce:tw-transition-none",
    leaveFrom: onscreen,
    leaveTo: offscreen,
  };
}

function getOverlayTransition() {
  return {
    enter:
      "tw-transition-opacity tw-duration-200 tw-ease-out motion-reduce:tw-transition-none",
    enterFrom: "tw-opacity-0",
    enterTo: "tw-opacity-100",
    leave:
      "tw-transition-opacity tw-duration-150 tw-ease-in motion-reduce:tw-transition-none",
    leaveFrom: "tw-opacity-100",
    leaveTo: "tw-opacity-0",
  };
}

function getBottomPadding(
  noPadding?: boolean,
  footer?: ReactNode
): string | number {
  if (footer !== undefined && footer !== null) return 0;
  return noPadding
    ? "env(safe-area-inset-bottom,0px)"
    : "calc(env(safe-area-inset-bottom,0px) + 1.5rem)";
}

function getBeforeLeaveProps(onBeforeLeave?: (() => void) | undefined) {
  return onBeforeLeave ? { beforeLeave: onBeforeLeave } : {};
}

/*
 * The overlay, the panel and the floating close button stay mounted but hidden
 * when their own leave ends. The Dialog still unmounts them with itself unless
 * keepMounted. Headless UI (2.2.9) does not show an unmounted child again when
 * the dialog reopens before its own leave has finished, which left a sheet
 * reopened while closing without a panel.
 */
function MobileDialogOverlay({
  onBeforeLeave,
  onAfterLeave,
}: {
  readonly onBeforeLeave?: (() => void) | undefined;
  readonly onAfterLeave?: (() => void) | undefined;
}) {
  return (
    <TransitionChild
      as={Fragment}
      unmount={false}
      {...getOverlayTransition()}
      {...getBeforeLeaveProps(onBeforeLeave)}
      {...(onAfterLeave ? { afterLeave: onAfterLeave } : {})}
    >
      <div className="tw-fixed tw-inset-0 tw-transform-gpu tw-bg-gray-700/60" />
    </TransitionChild>
  );
}

function getPanelClassNames({
  centered,
  isIos,
  tabletModal,
  maxWidthClass,
  desktopAlign,
}: {
  readonly centered: boolean;
  readonly isIos: boolean;
  readonly tabletModal?: boolean | undefined;
  readonly maxWidthClass?: string | undefined;
  readonly desktopAlign: "center" | "top";
}) {
  return clsx(
    "tw-pointer-events-auto tw-relative",
    centered
      ? ["tw-w-full", maxWidthClass ?? "tw-max-w-md"]
      : ["tw-w-screen", !tabletModal && "md:tw-max-w-screen-md"],
    !isIos && "tw-transform-gpu",
    !isIos && "tw-will-change-transform",
    !centered &&
      tabletModal && ["md:tw-w-full", maxWidthClass ?? "md:tw-max-w-md"],
    !centered &&
      tabletModal &&
      desktopAlign === "top" &&
      "md:tw-max-h-[calc(100vh-var(--mobile-wrapper-dialog-viewport-reserve))]"
  );
}

function getDragPanelClassNames(canDragToClose: boolean) {
  return clsx(
    "mobile-wrapper-dialog tw-pointer-events-auto tw-relative tw-w-full",
    canDragToClose &&
      "tw-will-change-transform motion-reduce:!tw-transition-none"
  );
}

function getContainerClassNames(
  tabletModal: boolean | undefined,
  desktopAlign: "center" | "top",
  centered: boolean
) {
  if (centered) {
    return "tw-pointer-events-none tw-fixed tw-inset-0 tw-flex tw-items-center tw-justify-center tw-px-3 tw-py-4 [--mobile-wrapper-dialog-keyboard-inset:var(--native-keyboard-inset-bottom,0px)] [--mobile-wrapper-dialog-viewport-reserve:2rem] sm:tw-p-6 sm:[--mobile-wrapper-dialog-viewport-reserve:3rem]";
  }
  return clsx(
    "tw-pointer-events-none tw-fixed tw-inset-x-0 tw-flex tw-max-w-full tw-justify-center tw-pt-10 [--mobile-wrapper-dialog-keyboard-inset:var(--native-keyboard-inset-bottom,0px)]",
    tabletModal && [
      "md:tw-inset-0 md:tw-p-6 md:[--mobile-wrapper-dialog-keyboard-inset:0px]",
      desktopAlign === "top"
        ? "md:tw-items-start md:tw-pt-[var(--mobile-wrapper-dialog-top-offset)] md:[--mobile-wrapper-dialog-resting-height:calc(100vh-var(--mobile-wrapper-dialog-viewport-reserve))] md:[--mobile-wrapper-dialog-top-offset:14vh] md:[--mobile-wrapper-dialog-viewport-reserve:calc(var(--mobile-wrapper-dialog-top-offset)+24px)]"
        : "md:tw-items-center md:tw-pt-0",
    ]
  );
}

function getSurfaceClassNames({
  centered,
  surfaceClassName,
  allowOverflow,
  tabletModal,
}: {
  readonly centered: boolean;
  readonly surfaceClassName?: string | undefined;
  readonly allowOverflow?: boolean | undefined;
  readonly tabletModal?: boolean | undefined;
}) {
  return clsx(
    "tw-flex tw-flex-col tw-ring-1 tw-ring-white/10 md:tw-shadow-2xl md:tw-shadow-black/60",
    // Headless UI may focus the zero-sized dialog root on touch devices.
    "group-focus-visible/sheet:tw-outline group-focus-visible/sheet:tw-outline-2 group-focus-visible/sheet:tw-outline-offset-[-3px] group-focus-visible/sheet:tw-outline-primary-400",
    centered ? "tw-rounded-xl" : "tw-rounded-t-2xl",
    surfaceClassName ?? "tw-bg-iron-950",
    allowOverflow
      ? "mobile-wrapper-dialog-overflow-surface tw-overflow-visible"
      : "tw-overflow-hidden",
    tabletModal && "md:tw-rounded-xl"
  );
}

function getPanelStyle({
  canDragToClose,
  dragOffset,
  isDragging,
}: {
  readonly canDragToClose: boolean;
  readonly dragOffset: number;
  readonly isDragging: boolean;
}): CSSProperties {
  if (!canDragToClose) {
    return { touchAction: "manipulation" };
  }

  return {
    touchAction: "manipulation",
    transform: `translate3d(0, ${dragOffset}px, 0)`,
    transition: isDragging
      ? "none"
      : "transform 150ms cubic-bezier(0.22, 1, 0.36, 1)",
  };
}

function FloatingCloseButton({
  show,
  tabletModal,
  onClose,
  mobileCloseButtonClassName,
  closeLabel,
  disabled,
}: {
  readonly show: boolean;
  readonly tabletModal?: boolean | undefined;
  readonly onClose: () => void;
  readonly mobileCloseButtonClassName?: string | undefined;
  readonly closeLabel: string;
  readonly disabled: boolean;
}) {
  if (!show) {
    return null;
  }

  return (
    // Stays mounted but hidden after its leave; see MobileDialogOverlay.
    <TransitionChild
      as={Fragment}
      unmount={false}
      enter="tw-duration-200 tw-ease-out motion-reduce:tw-transition-none"
      enterFrom="tw-opacity-0"
      enterTo="tw-opacity-100"
      leave="tw-duration-150 tw-ease-in motion-reduce:tw-transition-none"
      leaveFrom="tw-opacity-100"
      leaveTo="tw-opacity-0"
    >
      <div
        className={clsx(
          "tw-absolute -tw-top-16 tw-right-0 tw-flex tw-pr-2 tw-pt-4 md:tw-pr-0",
          tabletModal && "md:tw-hidden"
        )}
      >
        <MobileWrapperDialogCloseButton
          onClick={onClose}
          label={closeLabel}
          disabled={disabled}
          {...(mobileCloseButtonClassName
            ? { className: mobileCloseButtonClassName }
            : {})}
        />
      </div>
    </TransitionChild>
  );
}

function DragHandle({
  show,
  tabletModal,
  onToggleHeight,
  resizeLabel,
}: {
  readonly show?: boolean | undefined;
  readonly tabletModal?: boolean | undefined;
  readonly onToggleHeight?: (() => void) | undefined;
  readonly resizeLabel?: string | undefined;
}) {
  if (!show) {
    return null;
  }

  const gripClassName = "tw-h-1 tw-w-10 tw-rounded-full tw-bg-iron-700";
  if (onToggleHeight) {
    return (
      <button
        type="button"
        data-mobile-dialog-resize-handle
        aria-label={resizeLabel}
        onClick={onToggleHeight}
        className="tw-mx-auto tw-flex tw-h-6 tw-w-14 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        <span className={gripClassName} />
      </button>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={clsx(
        "tw-flex tw-justify-center tw-py-2",
        tabletModal && "md:tw-hidden"
      )}
    >
      <div className={gripClassName} />
    </div>
  );
}

export default function MobileWrapperDialog({
  id,
  className,
  title,
  eyebrow,
  subtitle,
  ariaLabel,
  isOpen,
  onClose,
  onBack,
  onEscape,
  onBeforeLeave,
  onAfterLeave,
  children,
  noPadding,
  tall,
  fixedHeight,
  expandableHeight = false,
  scrollableContent = true,
  fitVisualViewport = true,
  avoidKeyboard = true,
  keyboardTransitionEasing,
  tabletModal,
  centered = false,
  desktopAlign = "center",
  desktopTopOffset = 14,
  showScrollbar,
  allowOverflow,
  maxWidthClass,
  zIndexClassName = "tw-z-[1010]",
  headerClassName,
  headerVariant,
  titleActions,
  headerActions,
  mobileCloseButtonClassName,
  showDragHandle,
  enableDragToClose,
  onBeforeDragClose,
  showHeaderCloseButton = true,
  showCloseButton = true,
  showHeaderDivider,
  headerCloseButtonClassName,
  surfaceClassName,
  footer,
  titleClassName,
  focusTitleOnOpen = false,
  initialFocusRef,
  backLabel,
  closeLabel,
  closeOnBackdropClick = false,
  dismissible = true,
  busy = false,
  preserveFocusOnEscape = false,
  hideOnDesktopHover = false,
  keepMounted = false,
}: MobileWrapperDialogProps) {
  const locale = useBrowserLocale();
  const { isCapacitor, isIos } = useCapacitor();
  useLayoutViewportLock(isOpen && isCapacitor);
  const trackFocusedField = useCallback(
    (element: HTMLDivElement | null) => {
      if (!isOpen || !element) return;
      return observeFocusedField(element, {
        observeContentResize: true,
      }).disconnect;
    },
    [isOpen]
  );
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const isTouchDevice = useIsTouchDevice();
  const titleRef = useRef<HTMLElement>(null);
  const dialogInitialFocusRef =
    initialFocusRef ?? (focusTitleOnOpen ? titleRef : undefined);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dialogMount, setDialogMount] = useState<HTMLSpanElement | null>(null);
  const resolvedBackLabel = backLabel ?? t(locale, "common.back");
  const resolvedCloseLabel = closeLabel ?? t(locale, "common.close");
  const canDismiss = dismissible && !busy;
  const canResize =
    expandableHeight && canDismiss && (enableDragToClose ?? true);
  const [isExpanded, setIsExpanded] = useState(false);
  const expand = useCallback(() => setIsExpanded(true), []);
  const toggleHeight = () => setIsExpanded((expanded) => !expanded);
  const resizeLabel = isExpanded
    ? "common.collapseSheet"
    : "common.expandSheet";
  const {
    canDragToClose,
    dragOffset,
    dragTouchHandlers,
    handleAfterLeave,
    handleClose,
    isDragging,
  } = useMobileDialogDrag({
    dismissible: canDismiss,
    enableDragToClose: !centered && (enableDragToClose ?? true),
    tabletModal,
    onClose,
    onBeforeDragClose,
    onExpand: canResize && !isExpanded ? expand : undefined,
    onAfterLeave,
  });

  const bottomPadding = getBottomPadding(noPadding, footer);
  const panelClassNames = getPanelClassNames({
    centered,
    isIos,
    tabletModal,
    maxWidthClass,
    desktopAlign,
  });
  const dragPanelClassNames = getDragPanelClassNames(canDragToClose);
  const hasDragHandle =
    !centered &&
    (showDragHandle ?? (dismissible && (enableDragToClose ?? true)));
  const shouldShowDragHandle = hasDragHandle && (isTouchDevice || canResize);
  const containerClassNames = getContainerClassNames(
    tabletModal,
    desktopAlign,
    centered
  );
  const slideTransition = getSlideTransition(tabletModal, centered);
  const panelStyle = getPanelStyle({
    canDragToClose,
    dragOffset: Math.max(0, dragOffset),
    isDragging,
  });
  const surfaceClassNames = getSurfaceClassNames({
    centered,
    surfaceClassName,
    allowOverflow,
    tabletModal,
  });
  const contentClassNames = getMobileDialogContentClassNames({
    allowOverflow,
    noPadding,
    showScrollbar,
    hasDragHandle: shouldShowDragHandle,
    tabletModal,
    scrollableContent,
  });
  const surfaceStyle = getMobileDialogSurfaceStyle({
    tall: centered || tall === true,
    isCapacitor,
    fixedHeight,
    keyboardTransitionEasing,
    resize: canResize ? { isExpanded, dragOffset, isDragging } : undefined,
  });
  const showDesktopHeaderCloseButton =
    dismissible && showCloseButton && !!tabletModal && !showHeaderCloseButton;
  const showFloatingCloseButton =
    dismissible && showCloseButton && !showHeaderCloseButton;
  const showInlineHeaderCloseButton =
    dismissible && showCloseButton && !!showHeaderCloseButton;
  const shouldHideOnDesktopHover =
    hideOnDesktopHover && !isMobileLayoutViewport && !isTouchDevice;
  const dialogOpen = isOpen && dialogMount !== null;
  useAndroidBackLayer(dialogOpen, dialogRef, () => {
    if (canDismiss) (onEscape ?? onBack ?? handleClose)();
  });
  useRetainedDialogFocus(keepMounted, dialogOpen, dialogRef);

  const fitBrowserViewport = useMobileDialogBrowserViewport(
    avoidKeyboard && fitVisualViewport && !isCapacitor
  );

  useEffect(() => {
    if (!dialogOpen || !focusTitleOnOpen || initialFocusRef) {
      return;
    }

    const frame = globalThis.requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
    });

    return () => globalThis.cancelAnimationFrame(frame);
  }, [focusTitleOnOpen, initialFocusRef, dialogOpen, title]);

  if (shouldHideOnDesktopHover) {
    return null;
  }

  return (
    <>
      {/* Commit the in-tree mount before opening so Headless UI can resolve its
          modal boundary even after a menu has completed the global handoff.
          The stable callback ref also resets readiness when this surface hides. */}
      <span hidden aria-hidden="true" ref={setDialogMount} />
      <Dialog
        id={id}
        ref={dialogRef}
        as="div"
        open={dialogOpen}
        unmount={!keepMounted}
        className={clsx(
          "tailwind-scope tw-group/sheet",
          centered ? "tw-fixed tw-inset-0" : "tw-absolute",
          zIndexClassName,
          className
        )}
        onClose={handleClose}
        onKeyDown={(event) => {
          // Headless UI blurs focus before calling onClose for Escape. Keep
          // focus here, but let nested dialogs and portalled controls handle it.
          if (
            (busy || preserveFocusOnEscape || onEscape) &&
            !event.defaultPrevented &&
            event.key === "Escape" &&
            event.target instanceof Element &&
            event.target.closest('[role="dialog"], [role="alertdialog"]') ===
              event.currentTarget
          ) {
            event.preventDefault();
            if (!busy) (onEscape ?? handleClose)();
          }
        }}
        aria-label={ariaLabel}
        onFocusCapture={(event) => {
          // Touch dialogs default to container focus. Only an explicit content
          // target opts back into field focus for a user-opened composer.
          if (
            !dialogOpen ||
            !initialFocusRef ||
            event.target !== event.currentTarget
          )
            return;
          const container = event.currentTarget;
          // Let the dialog finish its touch-device fallback focus first.
          queueMicrotask(() => {
            const target = initialFocusRef.current;
            if (
              container.isConnected &&
              document.activeElement === container &&
              target &&
              container.contains(target)
            ) {
              target.focus({ preventScroll: true });
            }
          });
        }}
        {...(dialogInitialFocusRef
          ? { initialFocus: dialogInitialFocusRef }
          : {})}
      >
        <MobileDialogOverlay
          onBeforeLeave={centered ? undefined : onBeforeLeave}
          onAfterLeave={centered ? undefined : handleAfterLeave}
        />

        <div
          className="tw-fixed tw-inset-0"
          onClick={
            closeOnBackdropClick
              ? undefined
              : (event) => {
                  event.stopPropagation();
                  handleClose();
                }
          }
        >
          <div
            className={clsx(
              "tw-absolute tw-inset-0 tw-overflow-hidden",
              closeOnBackdropClick && "tw-pointer-events-none"
            )}
            onClick={
              closeOnBackdropClick ? undefined : (e) => e.stopPropagation()
            }
          >
            <div
              ref={fitVisualViewport ? fitBrowserViewport : undefined}
              className={containerClassNames}
              style={getMobileDialogContainerStyle({
                keyboardTransitionEasing,
                desktopTopOffset,
                canResize,
                avoidKeyboard,
              })}
            >
              {/* Stays mounted but hidden after its leave; see MobileDialogOverlay. */}
              <TransitionChild
                as={Fragment}
                unmount={false}
                {...slideTransition}
                {...(centered
                  ? {
                      ...getBeforeLeaveProps(onBeforeLeave),
                      afterLeave: handleAfterLeave,
                    }
                  : {})}
              >
                <div className={panelClassNames}>
                  <DialogPanel
                    data-testid={centered ? "centered-dialog-panel" : undefined}
                    className={dragPanelClassNames}
                    style={panelStyle}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FloatingCloseButton
                      show={showFloatingCloseButton}
                      tabletModal={tabletModal}
                      onClose={handleClose}
                      mobileCloseButtonClassName={mobileCloseButtonClassName}
                      closeLabel={resolvedCloseLabel}
                      disabled={busy}
                    />
                    <div
                      className={clsx(
                        surfaceClassNames,
                        canResize && "motion-reduce:!tw-transition-none"
                      )}
                      style={surfaceStyle}
                    >
                      <div
                        ref={trackFocusedField}
                        data-keyboard-scroll-container
                        className={contentClassNames}
                        style={{
                          paddingBottom: bottomPadding,
                        }}
                      >
                        <div
                          data-testid="mobile-dialog-header"
                          {...dragTouchHandlers}
                          style={
                            canDragToClose
                              ? { touchAction: "pan-x pinch-zoom" }
                              : undefined
                          }
                        >
                          <DragHandle
                            show={shouldShowDragHandle}
                            tabletModal={tabletModal}
                            onToggleHeight={
                              canResize ? toggleHeight : undefined
                            }
                            resizeLabel={
                              canResize ? t(locale, resizeLabel) : undefined
                            }
                          />
                          <MobileWrapperDialogHeader
                            title={title}
                            eyebrow={eyebrow}
                            subtitle={subtitle}
                            showDesktopCloseButton={
                              showDesktopHeaderCloseButton
                            }
                            onClose={handleClose}
                            onBack={dismissible ? onBack : undefined}
                            disabled={busy}
                            className={headerClassName}
                            variant={headerVariant}
                            titleActions={titleActions}
                            headerActions={headerActions}
                            showHeaderCloseButton={showInlineHeaderCloseButton}
                            showHeaderDivider={showHeaderDivider}
                            headerCloseButtonClassName={
                              headerCloseButtonClassName
                            }
                            titleClassName={titleClassName}
                            titleRef={titleRef}
                            backLabel={resolvedBackLabel}
                            closeLabel={resolvedCloseLabel}
                          />
                        </div>
                        {children}
                      </div>
                      {footer}
                    </div>
                  </DialogPanel>
                </div>
              </TransitionChild>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
