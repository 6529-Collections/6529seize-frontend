"use client";
import useDialogKeyboard, {
  DIALOG_KEYBOARD_VIEWPORT_STYLE,
} from "@/hooks/useDialogKeyboard";

import IconButton from "@/components/utils/button/IconButton";

import {
  Description,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useRef, type ReactNode } from "react";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { hasContent } from "./hasContent";

/**
 * The scrolling region of a `scrollBody` dialog's content: it takes the
 * height left between the title and the footer and scrolls inside it, so
 * the footer never covers content on a short screen.
 */
export const E2EE_DIALOG_SCROLL_REGION =
  "tw-min-h-0 tw-overflow-y-auto tw-overscroll-contain tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500";

interface E2eeDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: ReactNode | undefined;
  readonly closeLabel: string;
  readonly children?: ReactNode | undefined;
  readonly footer?: ReactNode | undefined;
  readonly hideCloseButton?: boolean;
  readonly scrollBody?: boolean;
  readonly phoneSheet?: boolean;
  readonly size?: "sm" | "md" | undefined;
}

/**
 * Modal dialog for encrypted-chat flows. Headless UI traps focus, closes on
 * Escape and returns focus to the trigger when it closes. It eases in with
 * the shared 125 ms sidebar motion, and appears instantly with reduced motion.
 */
export function E2eeDialog({
  open,
  onClose,
  title,
  description,
  closeLabel,
  children,
  footer,
  size = "sm",
  hideCloseButton = false,
  scrollBody = false,
  phoneSheet = false,
}: E2eeDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const keyboardViewportRef = useDialogKeyboard(open);
  useAndroidBackLayer(open, dialogRef, onClose);
  const widthClass = size === "md" ? "tw-max-w-xl" : "tw-max-w-md";
  const cardViewportClass = scrollBody
    ? "tw-fixed tw-inset-x-0 tw-bottom-[env(safe-area-inset-bottom)] tw-top-[env(safe-area-inset-top)] tw-overflow-y-auto tw-p-4"
    : "tw-fixed tw-inset-0 tw-overflow-y-auto tw-p-4";
  const cardAlignmentClass = scrollBody
    ? "tw-items-center"
    : "tw-items-end sm:tw-items-center";
  const cardHeightClass = scrollBody
    ? "tw-flex tw-max-h-[calc((100dvh_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))_*_0.85)] tw-flex-col"
    : "";
  const viewportClass = phoneSheet
    ? "tw-fixed tw-inset-x-0 tw-top-0 tw-overflow-hidden tw-pt-[calc(env(safe-area-inset-top,0px)+8px)]"
    : cardViewportClass;
  const alignmentClass = phoneSheet
    ? "tw-h-full"
    : `tw-flex tw-min-h-full tw-justify-center ${cardAlignmentClass}`;
  const panelClass = phoneSheet
    ? "tw-flex tw-h-full tw-flex-col tw-overflow-hidden tw-rounded-t-2xl motion-safe:tw-transition-transform motion-safe:tw-duration-200 motion-safe:tw-ease-out data-[closed]:tw-translate-y-full"
    : `${widthClass} ${cardHeightClass} tw-rounded-xl tw-p-5 motion-safe:tw-animate-sidebar-control-in`;
  const body = (
    <>
      {hasContent(description) ? (
        <Description className="tw-mb-0 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-400">
          {description}
        </Description>
      ) : null}
      {hasContent(children) ? (
        <div
          className={
            scrollBody ? "tw-mt-3 tw-flex tw-min-h-0 tw-flex-col" : "tw-mt-4"
          }
        >
          {children}
        </div>
      ) : null}
    </>
  );
  return (
    <Dialog
      ref={dialogRef}
      open={open}
      onClose={onClose}
      transition={phoneSheet}
      className="tailwind-scope tw-relative tw-z-[1000]"
    >
      <DialogBackdrop className="tw-fixed tw-inset-0 tw-bg-iron-950/80 motion-safe:tw-animate-sidebar-account-fade-in" />
      <div
        ref={keyboardViewportRef}
        style={
          scrollBody && !phoneSheet
            ? {
                ...DIALOG_KEYBOARD_VIEWPORT_STYLE,
                bottom:
                  "max(env(safe-area-inset-bottom, 0px), var(--native-keyboard-inset-bottom, 0px))",
              }
            : DIALOG_KEYBOARD_VIEWPORT_STYLE
        }
        className={viewportClass}
      >
        <div className={alignmentClass}>
          <DialogPanel
            data-e2ee-phone-sheet={phoneSheet ? "" : undefined}
            transition={phoneSheet}
            className={`${panelClass} tw-w-full tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-shadow-2xl`}
          >
            <div
              className={`tw-flex tw-shrink-0 tw-justify-between tw-gap-4 ${phoneSheet ? "tw-items-center tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3" : "tw-items-start"}`}
            >
              <DialogTitle className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50">
                {title}
              </DialogTitle>
              {!hideCloseButton && (
                <IconButton
                  type="button"
                  onClick={onClose}
                  aria-label={closeLabel}
                  size={36}
                  variant="ghost"
                >
                  <XMarkIcon aria-hidden="true" className="tw-size-5" />
                </IconButton>
              )}
            </div>
            {phoneSheet ? (
              <div
                data-keyboard-scroll-container=""
                className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overscroll-contain tw-px-4 tw-pb-[max(1rem,env(safe-area-inset-bottom,0px))] tw-pt-2"
              >
                {body}
              </div>
            ) : (
              body
            )}
            {hasContent(footer) ? (
              <div className="tw-mt-5 tw-flex tw-flex-col-reverse tw-gap-3 sm:tw-flex-row sm:tw-justify-end">
                {footer}
              </div>
            ) : null}
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
