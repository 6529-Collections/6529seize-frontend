"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import IconButton from "@/components/utils/button/IconButton";

import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import LazyEmojiPicker, {
  type EmojiPickerSelection,
} from "@/components/waves/LazyEmojiPicker";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useDropReaction } from "@/hooks/drops/useDropReaction";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import DropActionTooltip from "./DropActionTooltip";

const WaveDropActionsAddReaction: React.FC<{
  readonly drop: ExtendedDrop;
  readonly isMobile?: boolean | undefined;
  readonly onAddReaction?: (() => void) | undefined;
  readonly dialogZIndexClassName?: string | undefined;
  readonly onMobilePickerOpen?: (() => void) | undefined;
  readonly mobileButtonRef?: React.Ref<HTMLButtonElement> | undefined;
  readonly size?: "default" | "compact" | undefined;
  readonly updateCurationCache?: boolean | undefined;
}> = ({
  drop,
  isMobile = false,
  onAddReaction,
  dialogZIndexClassName,
  onMobilePickerOpen,
  mobileButtonRef,
  size = "default",
  updateCurationCache = false,
}) => {
  const locale = useBrowserLocale();
  const { react, canReact, hasReactionSession } = useDropReaction(drop, {
    source: "picker",
    onSuccess: onAddReaction,
    updateCurationCache,
  });
  const [showPicker, setShowPicker] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const pickerContainerRef = useRef<HTMLDivElement | null>(null);
  const desktopIconSizeClass = size === "compact" ? "tw-size-4" : "tw-size-5";

  const handleEmojiSelect = (emoji: EmojiPickerSelection) => {
    const emojiText = `:${emoji.id ?? ""}:`;
    setShowPicker(false);
    void react(emojiText);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        showPicker &&
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setShowPicker(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && showPicker) {
        setShowPicker(false);
      }
    };

    if (showPicker) {
      document.addEventListener("mousedown", handleClickOutside);
      // Emoji Mart consumes key events in its shadow-root search input.
      document.addEventListener("keydown", handleEscape, true);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape, true);
    };
  }, [showPicker]);

  if (!hasReactionSession) {
    return null;
  }

  const onReact = () => {
    if (!canReact) return;
    if (isMobile && onMobilePickerOpen) {
      onMobilePickerOpen();
      return;
    }
    setShowPicker((isPickerOpen) => !isPickerOpen);
  };

  const mobileContent = (
    <button
      ref={mobileButtonRef}
      type="button"
      className={`tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 ${
        canReact ? "active:tw-bg-iron-800" : "tw-cursor-default tw-opacity-50"
      } tw-transition-colors tw-duration-200`}
      onClick={onReact}
      disabled={!canReact}
    >
      <svg
        className="tw-size-5 tw-flex-shrink-0 tw-text-iron-300"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        fill="currentColor"
        viewBox="0 0 24 24"
        strokeWidth="1.5"
        stroke="currentColor"
      >
        <g transform="scale(0.024)">
          <path d="M958 104h-62V43q0-17-12-29T855 2h-87q-17 0-29 12t-12 29v61h-62q-17 0-29 12t-12 29v4q-81-34-169-34-116 0-217 59-97 57-154 154-58 100-58 216.5T84 761q57 98 154 155 101 58 217.5 58T672 916q97-57 154-155 59-100 59-216 0-88-34-168h4q17 0 29-12t12-29v-62h62q17 0 29-12t12-29v-88q0-17-12-29t-29-12zM644 348q29 0 49.5 20.5t20.5 49-20.5 49T644 487t-49.5-20.5-20.5-49 20.5-49T644 348zm-377 0q29 0 49.5 20.5t20.5 49-20.5 49T267 487t-49.5-20.5-20.5-49 20.5-49T267 348zm473 255q-10 70-50.5 126.5t-102 88.5-132 32-132-32-102-88.5T171 603q-2-16 8.5-27.5T206 564h499q16 0 26.5 11.5T740 603zm218-370H855v103h-87V233H665v-88h103V43h87v102h103v88z"></path>
        </g>
      </svg>
      <span className="tw-text-base tw-font-semibold tw-text-iron-300">
        {drop.context_profile_context?.reaction
          ? t(locale, "waves.dropControls.dropActions.updateReaction")
          : t(locale, "waves.dropControls.dropActions.addReaction")}
      </span>
    </button>
  );

  const desktopContent = (
    <DropActionTooltip
      content={
        <span className="tw-text-xs">
          {drop.context_profile_context?.reaction
            ? t(locale, "waves.dropControls.dropActions.updateReaction")
            : t(locale, "waves.dropControls.dropActions.addReaction")}
        </span>
      }
      disabled={!canReact || showPicker}
    >
      <IconButton
        ref={buttonRef}
        type="submit"
        layout="drop-reaction"
        className="picker-button"
        onClick={onReact}
        disabled={!canReact}
        aria-label={t(locale, "waves.drop.actions.reactionPickerLabel")}
      >
        <svg
          className={`${desktopIconSizeClass} tw-flex-shrink-0 tw-transition tw-duration-300 tw-ease-out ${
            !canReact && "tw-opacity-50"
          }`}
          xmlns="http://www.w3.org/2000/svg"
          fill="currentColor"
          viewBox="0 0 24 24"
          strokeWidth="1.5"
          stroke="currentColor"
        >
          <g transform="scale(0.024)">
            <path d="M958 104h-62V43q0-17-12-29T855 2h-87q-17 0-29 12t-12 29v61h-62q-17 0-29 12t-12 29v4q-81-34-169-34-116 0-217 59-97 57-154 154-58 100-58 216.5T84 761q57 98 154 155 101 58 217.5 58T672 916q97-57 154-155 59-100 59-216 0-88-34-168h4q17 0 29-12t12-29v-62h62q17 0 29-12t12-29v-88q0-17-12-29t-29-12zM644 348q29 0 49.5 20.5t20.5 49-20.5 49T644 487t-49.5-20.5-20.5-49 20.5-49T644 348zm-377 0q29 0 49.5 20.5t20.5 49-20.5 49T267 487t-49.5-20.5-20.5-49 20.5-49T267 348zm473 255q-10 70-50.5 126.5t-102 88.5-132 32-132-32-102-88.5T171 603q-2-16 8.5-27.5T206 564h499q16 0 26.5 11.5T740 603zm218-370H855v103h-87V233H665v-88h103V43h87v102h103v88z"></path>
          </g>
        </svg>
      </IconButton>
    </DropActionTooltip>
  );

  return (
    <>
      {isMobile ? mobileContent : desktopContent}
      {/* Desktop Picker */}
      {!isMobile &&
        showPicker &&
        createPortal(
          <div className="tw-fixed tw-inset-0 tw-z-1000 tw-flex tw-items-center tw-justify-center tw-bg-black/50">
            <div
              ref={pickerContainerRef}
              className="tw-rounded-lg tw-bg-iron-800 tw-p-px tw-shadow-lg"
            >
              <LazyEmojiPicker onEmojiSelect={handleEmojiSelect} autoFocus />
            </div>
          </div>,
          document.body
        )}

      {/* Mobile Picker */}
      {isMobile && !onMobilePickerOpen && (
        <MobileWrapperDialog
          isOpen={showPicker}
          onClose={() => setShowPicker(false)}
          zIndexClassName={dialogZIndexClassName}
          className="[--mobile-wrapper-dialog-viewport-reserve:max(4rem,env(safe-area-inset-top,0px))]"
          scrollableContent={false}
          headerCloseButtonClassName="!tw-size-11"
        >
          <div
            className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-items-center tw-overflow-y-auto"
            onTouchMove={(e) => e.stopPropagation()}
          >
            <LazyEmojiPicker onEmojiSelect={handleEmojiSelect} autoFocus />
          </div>
        </MobileWrapperDialog>
      )}
    </>
  );
};

export default WaveDropActionsAddReaction;
