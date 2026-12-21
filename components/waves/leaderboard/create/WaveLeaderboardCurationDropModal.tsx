"use client";

import "@/i18n/namespaces/wave-results-panel";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import IconButton from "@/components/utils/button/IconButton";

import { trapTabFocus } from "@/components/utils/modal/focusTrap";
import type { ApiWave } from "@/generated/models/ApiWave";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { WaveDropCreate } from "./WaveDropCreate";

interface WaveLeaderboardCurationDropModalProps {
  readonly isOpen: boolean;
  readonly wave: ApiWave;
  readonly onClose: () => void;
  readonly initialUrl?: string | null | undefined;
}

export function WaveLeaderboardCurationDropModal({
  isOpen,
  wave,
  onClose,
  initialUrl = null,
}: WaveLeaderboardCurationDropModalProps) {
  const locale = useBrowserLocale();
  const canUseDOM = typeof document !== "undefined";
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const onCloseRef = useRef(onClose);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const activeElement = document.activeElement;
    previouslyFocusedElementRef.current =
      activeElement instanceof HTMLElement ? activeElement : null;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusInitialTarget = () => {
      const initialTarget =
        closeButtonRef.current ?? titleRef.current ?? panelRef.current;
      initialTarget?.focus();
    };
    focusInitialTarget();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const panel = panelRef.current;
      if (!panel) {
        return;
      }

      trapTabFocus(event, panel);
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", onKeyDown);

      const previouslyFocusedElement = previouslyFocusedElementRef.current;
      if (previouslyFocusedElement?.isConnected) {
        previouslyFocusedElement.focus();
      }
      previouslyFocusedElementRef.current = null;
    };
  }, [isOpen]);

  if (!canUseDOM || !isOpen) {
    return null;
  }

  return createPortal(
    <dialog
      open
      aria-modal="true"
      aria-labelledby="leaderboard-drop-art-title"
      className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1000] tw-m-0 tw-h-full tw-w-full tw-max-w-none tw-border-0 tw-bg-gray-600/50 tw-p-0 tw-outline-none tw-backdrop-blur-[1px]"
      data-testid="curation-drop-modal"
    >
      <button
        type="button"
        onClick={onClose}
        className="tw-fixed tw-inset-0 tw-cursor-default tw-border-0 tw-bg-transparent tw-p-0"
        aria-label={t(locale, "waves.resultsPanel.dropArtwork.closeModal")}
        tabIndex={-1}
      />
      <div className="tw-relative tw-z-10 tw-flex tw-h-full tw-items-start tw-justify-center tw-px-4 tw-pb-4 tw-pt-[calc(env(safe-area-inset-top,0px)+1rem)] lg:tw-items-center">
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="tw-max-h-[90vh] tw-w-full tw-max-w-3xl tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-shadow-2xl"
          data-testid="curation-drop-modal-panel"
          tabIndex={-1}
        >
          <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-b tw-border-solid tw-border-iron-800 tw-p-6">
            <h2
              id="leaderboard-drop-art-title"
              ref={titleRef}
              className="tw-mb-0 tw-text-2xl tw-font-bold tw-text-white"
              tabIndex={-1}
            >
              {t(locale, "waves.resultsPanel.dropArtwork.dialogHeading")}
            </h2>
            <IconButton
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              size={36}
              variant="outline"
              shape="circle"
              aria-label={t(locale, "common.closeModal")}
            >
              <XMarkIcon className="tw-size-6 tw-flex-shrink-0" />
            </IconButton>
          </div>

          <div className="tw-max-h-[calc(90vh-88px)] tw-overflow-y-auto tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300">
            <div className="tw-px-6 tw-pb-6 tw-pt-5">
              <p className="tw-mb-5 tw-max-w-lg tw-text-base tw-text-iron-400">
                {t(
                  locale,
                  "waves.resultsPanel.dropArtwork.submissionInstruction"
                )}
              </p>
              <WaveDropCreate
                wave={wave}
                onSuccess={onClose}
                isCurationLeaderboard
                initialCurationUrl={initialUrl}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </dialog>,
    document.body
  );
}
