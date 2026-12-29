"use client";

import "@/i18n/namespaces/entry-edit";
import { useCompetitionSubmissionWave } from "@/hooks/competitions/useCompetitionSubmissionWave";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import React, { Fragment, useMemo, useRef, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import MemesArtSubmissionContainer, {
  type MemesArtSubmissionHandle,
} from "./submission/MemesArtSubmissionContainer";
import MemesArtSubmissionDraftLoader from "./submission/MemesArtSubmissionDraftLoader";
import MemesArtSubmissionLoading from "./submission/MemesArtSubmissionLoading";
import { isKeyboardTextEntryElement } from "@/hooks/nativeKeyboardFocus";
import { useDropDetailMetadata } from "@/components/waves/drop/useDropDetailMetadata";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import "@/i18n/namespaces/memes-submission";
import { t, type MessageKey } from "@/i18n/messages";
import useDialogKeyboard, {
  DIALOG_KEYBOARD_VIEWPORT_STYLE,
} from "@/hooks/useDialogKeyboard";

const NATIVE_KEYBOARD_LAYOUT_TRANSITION_DURATION =
  "var(--native-keyboard-layout-transition-duration, 0ms)";

const metadataActionClasses =
  "tw-min-h-11 tw-max-w-full tw-whitespace-normal tw-rounded-lg tw-bg-iron-800 tw-px-4 tw-[overflow-wrap:anywhere] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";

interface MemesArtSubmissionModalProps {
  readonly isOpen: boolean;
  readonly wave: ApiWave;
  readonly onClose: () => void;
  readonly sourceDrop?: ExtendedDrop | undefined;
  readonly onSourceDropDeleted?: (() => void) | undefined;
  /** Edit the entry of `sourceDrop` in place (its first 15 minutes). */
  readonly editing?: boolean | undefined;
}

/** Wait for complete saved metadata before initializing a resubmission, with retry and close available. */
const MemesArtSubmissionModal: React.FC<MemesArtSubmissionModalProps> = ({
  isOpen,
  wave,
  onClose,
  sourceDrop,
  onSourceDropDeleted,
  editing = false,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const keyboardViewportRef = useDialogKeyboard(isOpen);
  const submissionRef = useRef<MemesArtSubmissionHandle>(null);
  const requestClose = () => {
    if (submissionRef.current) submissionRef.current.requestClose();
    else onClose();
  };
  useAndroidBackLayer(isOpen, dialogRef, requestClose);
  const preventDeleteNavigation = (event: KeyboardEvent<HTMLDivElement>) => {
    if (sourceDrop || event.defaultPrevented || event.nativeEvent.isComposing)
      return;
    if (event.key !== "Backspace" && event.key !== "Delete") return;
    const path = event.nativeEvent.composedPath();
    if (!path.includes(event.currentTarget)) return;
    if (
      path.some(
        (element) =>
          element instanceof Element && isKeyboardTextEntryElement(element)
      )
    )
      return;
    event.preventDefault();
  };
  const locale = useBrowserLocale();
  const { metadata, metadataState } = useDropDetailMetadata(sourceDrop, isOpen);
  const hydratedSourceDrop = useMemo(
    () => (sourceDrop && metadata ? { ...sourceDrop, metadata } : undefined),
    [sourceDrop, metadata]
  );
  const target = useCompetitionSubmissionWave(wave, isOpen);
  let dialogTitle = t(
    locale,
    sourceDrop
      ? "memes.submission.shell.resubmitTitle"
      : "memes.submission.shell.submitTitle"
  );
  if (sourceDrop && editing)
    dialogTitle = t(locale, "memes.entryEdit.dialogTitle");
  const opacityTransition = sourceDrop
    ? {
        enter:
          "tw-transition-opacity tw-duration-200 tw-ease-out motion-reduce:tw-transition-none",
        enterFrom: "tw-opacity-0",
        enterTo: "tw-opacity-100",
        leave:
          "tw-transition-opacity tw-duration-150 tw-ease-in motion-reduce:tw-transition-none",
        leaveFrom: "tw-opacity-100",
        leaveTo: "tw-opacity-0",
      }
    : {};
  let metadataMessageKey: MessageKey = "memes.submission.resubmit.loaded";
  if (metadataState.status === "loading") {
    metadataMessageKey = "memes.submission.resubmit.loading";
  } else if (metadataState.status === "error") {
    metadataMessageKey = "memes.submission.resubmit.loadError";
  }

  if (typeof document === "undefined") return null;

  const SubmissionForm = sourceDrop
    ? MemesArtSubmissionContainer
    : MemesArtSubmissionDraftLoader;
  const submissionContent = target.wave ? (
    <SubmissionForm
      ref={sourceDrop ? undefined : submissionRef}
      onClose={onClose}
      wave={target.wave}
      sourceDrop={hydratedSourceDrop}
      onSourceDropDeleted={onSourceDropDeleted}
      editing={editing}
    />
  ) : (
    <MemesArtSubmissionLoading
      title={dialogTitle}
      onClose={onClose}
      error={!target.pending}
      retry={target.retry}
    />
  );
  const waitingForMetadata = sourceDrop && metadataState.status !== "ready";
  const metadataPanel = sourceDrop && (
    <div
      className={
        waitingForMetadata
          ? "tw-[overflow-wrap:anywhere] tw-min-h-0 tw-space-y-4 tw-overflow-y-auto tw-rounded-xl tw-bg-iron-950 tw-p-6 tw-text-iron-100"
          : "tw-sr-only"
      }
    >
      {waitingForMetadata && <h2 className="tw-sr-only">{dialogTitle}</h2>}
      <p role="status" aria-live="polite" aria-atomic="true" className="tw-m-0">
        {t(locale, metadataMessageKey)}
      </p>
      {waitingForMetadata && (
        <div className="tw-flex tw-flex-wrap tw-gap-3">
          {metadataState.status === "error" && (
            <button
              type="button"
              onClick={metadataState.retry}
              className={metadataActionClasses}
            >
              {t(locale, "memes.submission.resubmit.retry")}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={metadataActionClasses}
          >
            {t(locale, "singleDrop.close")}
          </button>
        </div>
      )}
    </div>
  );

  return createPortal(
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog
        ref={dialogRef}
        aria-label={dialogTitle}
        className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1020] tw-overflow-hidden"
        onClose={requestClose}
        onKeyDown={preventDeleteNavigation}
      >
        <TransitionChild as={Fragment} {...opacityTransition}>
          <DialogBackdrop
            data-testid="memes-art-submission-modal-backdrop"
            className="tw-fixed tw-inset-0 tw-bg-gray-600/80 tw-backdrop-blur-sm"
          />
        </TransitionChild>

        <div
          ref={keyboardViewportRef}
          style={DIALOG_KEYBOARD_VIEWPORT_STYLE}
          className="tw-fixed tw-inset-0 tw-flex tw-items-start tw-justify-center md:tw-inset-4 md:tw-items-center md:[--dialog-bottom-reserve:1rem]"
        >
          <TransitionChild as={Fragment} {...opacityTransition}>
            <DialogPanel
              data-testid="memes-art-submission-modal-panel"
              className="tw-flex tw-h-[min(var(--dialog-viewport-height,100dvh),calc(100dvh-var(--native-keyboard-inset-bottom,0px)))] tw-max-h-[min(var(--dialog-viewport-height,100dvh),calc(100dvh-var(--native-keyboard-inset-bottom,0px)))] tw-w-full tw-max-w-screen-xl tw-flex-col tw-transition-[height,max-height] tw-ease-out motion-reduce:tw-transition-none md:tw-h-full md:tw-max-h-none"
              style={{
                transitionDuration: NATIVE_KEYBOARD_LAYOUT_TRANSITION_DURATION,
                transitionTimingFunction:
                  "var(--native-keyboard-layout-transition-easing, ease-out)",
              }}
            >
              <div className="tw-flex tw-h-full tw-flex-col tw-overflow-hidden">
                {metadataPanel}
                {!waitingForMetadata && submissionContent}
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>,
    document.body
  );
};

export default MemesArtSubmissionModal;
