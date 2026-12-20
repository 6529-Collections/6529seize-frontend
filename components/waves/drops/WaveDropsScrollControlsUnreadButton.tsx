"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import IconButton from "@/components/utils/button/IconButton";

import type { MouseEvent } from "react";
import { useCallback } from "react";
import { useSwipeDismiss } from "./useSwipeDismiss";
import { formatCountLabel } from "./wave-drops-scroll-controls.utils";

interface WaveDropsScrollControlsUnreadButtonProps {
  readonly unreadDividerSerialNo: number | null;
  readonly unreadCount?: number | undefined;
  readonly isPointingUp: boolean;
  readonly isCombined: boolean;
  readonly combinedWidthClassName: string;
  readonly roundedClassName: string;
  readonly onScrollToUnread: (serialNo: number) => void;
  readonly onDismissUnread: () => void;
}

export function WaveDropsScrollControlsUnreadButton({
  unreadDividerSerialNo,
  unreadCount,
  isPointingUp,
  isCombined,
  combinedWidthClassName,
  roundedClassName,
  onScrollToUnread,
  onDismissUnread,
}: WaveDropsScrollControlsUnreadButtonProps) {
  const locale = useBrowserLocale();
  const { swipeOffset, swipeOpacity, consumeSuppressClick, handlers } =
    useSwipeDismiss({
      onDismiss: onDismissUnread,
    });

  const handleDismiss = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (consumeSuppressClick()) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      onDismissUnread();
    },
    [consumeSuppressClick, onDismissUnread]
  );

  const handleUnreadClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      if (consumeSuppressClick()) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      if (unreadDividerSerialNo !== null) {
        onScrollToUnread(unreadDividerSerialNo);
      }
    },
    [consumeSuppressClick, onScrollToUnread, unreadDividerSerialNo]
  );

  const unreadCountLabel = formatCountLabel(unreadCount);
  const hasUnreadCount = unreadCountLabel !== null;

  const unreadArrowIcon = (
    <svg
      aria-hidden="true"
      className="tw-size-4 tw-flex-shrink-0"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        d={
          isPointingUp
            ? "M5 10l7-7m0 0l7 7m-7-7v18"
            : "M19 14l-7 7m0 0l-7-7m7 7V3"
        }
      />
    </svg>
  );

  const unreadContent = isCombined ? (
    unreadArrowIcon
  ) : (
    <>
      {unreadArrowIcon}
      {hasUnreadCount ? (
        <span className="tw-text-sm tw-font-medium">{unreadCountLabel}</span>
      ) : null}
    </>
  );

  return (
    <div className="tw-relative tw-flex-shrink-0">
      <IconButton
        type="button"
        onClick={handleDismiss}
        layout="unread-dismiss"
        className="tw-absolute tw-right-full tw-top-1/2 tw-mr-2 -tw-translate-y-1/2"
        aria-label={t(locale, "waves.dropControls.waveChat.dismissLabel")}
      >
        <svg
          aria-hidden="true"
          className="tw-size-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.5"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </IconButton>
      <button
        type="button"
        onClick={handleUnreadClick}
        {...handlers}
        style={{
          transform: `translateX(${swipeOffset}px)`,
          opacity: swipeOpacity,
          transition:
            swipeOffset === 0 ? "transform 0.2s, opacity 0.2s" : "none",
        }}
        className={`tw-flex tw-h-10 tw-min-w-[2.75rem] tw-cursor-pointer tw-items-center tw-justify-center tw-gap-2 tw-border-0 tw-bg-primary-500 tw-px-4 tw-text-white hover:tw-bg-primary-600 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:!tw-transition-none lg:tw-h-8 ${roundedClassName} ${isCombined ? combinedWidthClassName : ""}`}
        aria-label={t(
          locale,
          "waves.dropControls.waveChat.scrollToFirstUnreadLabel"
        )}
      >
        {unreadContent}
      </button>
    </div>
  );
}
