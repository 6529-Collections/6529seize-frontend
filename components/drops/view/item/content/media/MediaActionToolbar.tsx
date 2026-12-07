"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import { useFullScreenSupported } from "@/hooks/useFullScreenSupported";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import {
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  ArrowsPointingOutIcon,
  ShareIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import type React from "react";

const BASE_BUTTON_CLASS =
  "tw-inline-flex tw-size-9 tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-text-iron-100 tw-transition tw-duration-200 desktop-hover:hover:tw-bg-iron-700 disabled:tw-cursor-default disabled:tw-opacity-60";

const INLINE_MEDIA_ACTIONS_REVEAL_CLASS =
  "tw-hidden desktop-hover:tw-flex desktop-hover:tw-pointer-events-none desktop-hover:tw-opacity-0 desktop-hover:tw-transition-opacity desktop-hover:tw-duration-200 desktop-hover:group-hover/media:tw-pointer-events-auto desktop-hover:group-hover/media:tw-opacity-100 group-focus-within/media:tw-flex group-focus-within/media:tw-pointer-events-auto group-focus-within/media:tw-opacity-100 motion-reduce:tw-transition-none";

type MediaActionLabels = {
  readonly close?: string | undefined;
  readonly download?: string | undefined;
  readonly downloading?: string | undefined;
  readonly fullscreen?: string | undefined;
};

function ToolbarButton({
  label,
  onClick,
  disabled = false,
  children,
  className,
}: {
  readonly label: string;
  readonly onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  readonly disabled?: boolean | undefined;
  readonly children: React.ReactNode;
  readonly className?: string | undefined;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={clsx(BASE_BUTTON_CLASS, className)}
    >
      {children}
    </button>
  );
}

function useMediaActionLabels(
  labels: MediaActionLabels | undefined,
  hasShare: boolean
) {
  const { isCapacitor } = useCapacitor();
  const locale = useBrowserLocale();
  return {
    close: labels?.close ?? t(locale, "media.close"),
    // Media downloads in the phone apps open the system share panel (see
    // downloadMediaUrl), so the control says what it does there and, like
    // "Download media", what it saves. Apps that save to the device pass a
    // separate share action, and their download control downloads.
    download:
      isCapacitor && !hasShare
        ? t(locale, "media.saveOrShareMedia")
        : (labels?.download ?? t(locale, "media.video.download")),
    share: t(locale, "saveToDevice.shareMedia"),
    downloading: labels?.downloading ?? t(locale, "media.video.downloading"),
    fullscreen: labels?.fullscreen ?? t(locale, "media.video.fullscreen"),
  };
}

const stopAndRun =
  (handler: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    handler();
  };

export function InlineMediaActions({
  onDownload,
  onShare,
  onOpen,
  onFullscreen,
  openLabel,
  isDownloading,
  fullscreenTargetAvailable,
  variant,
  position = "top-right",
  visibility = "always",
  labels,
  className,
  style,
  children,
}: {
  readonly onDownload?: (() => void) | undefined;
  /** Opens the share panel in phone apps whose download saves the file. */
  readonly onShare?: (() => void) | undefined;
  readonly onOpen?: (() => void) | undefined;
  readonly onFullscreen?: (() => void) | undefined;
  readonly openLabel?: string | undefined;
  readonly isDownloading: boolean;
  readonly fullscreenTargetAvailable?: boolean | undefined;
  readonly variant: "image" | "video" | "html";
  readonly position?: "top-right" | "bottom-right" | undefined;
  readonly visibility?: "always" | "desktop-hover" | undefined;
  readonly labels?: MediaActionLabels | undefined;
  readonly className?: string | undefined;
  readonly style?: React.CSSProperties | undefined;
  readonly children?: React.ReactNode;
}) {
  const actionLabels = useMediaActionLabels(labels, Boolean(onShare));
  const supportsFullScreen = useFullScreenSupported();
  const canFullscreen =
    (variant === "image" || variant === "html") &&
    Boolean(onFullscreen) &&
    Boolean(fullscreenTargetAvailable) &&
    supportsFullScreen;
  const positionClassName =
    position === "bottom-right"
      ? "tw-bottom-[5px] tw-right-[5px]"
      : "tw-right-[5px] tw-top-[5px]";

  return (
    <div
      style={style}
      className={clsx(
        "tw-absolute tw-z-30 tw-overflow-hidden tw-rounded-lg tw-bg-iron-950/90 tw-shadow-lg tw-shadow-black/20 tw-ring-1 tw-ring-inset tw-ring-iron-700/60 tw-backdrop-blur",
        visibility === "desktop-hover"
          ? INLINE_MEDIA_ACTIONS_REVEAL_CLASS
          : "tw-flex",
        positionClassName,
        className
      )}
    >
      {children}
      {canFullscreen && (
        <ToolbarButton
          label={actionLabels.fullscreen}
          onClick={stopAndRun(onFullscreen!)}
        >
          <ArrowsPointingOutIcon className="tw-size-4" aria-hidden="true" />
        </ToolbarButton>
      )}
      {onOpen && openLabel && (
        <ToolbarButton label={openLabel} onClick={stopAndRun(onOpen)}>
          <ArrowTopRightOnSquareIcon className="tw-size-4" aria-hidden="true" />
        </ToolbarButton>
      )}
      {onDownload && (
        <ToolbarButton
          label={
            isDownloading ? actionLabels.downloading : actionLabels.download
          }
          onClick={stopAndRun(onDownload)}
          disabled={isDownloading}
        >
          <ArrowDownTrayIcon className="tw-size-4" aria-hidden="true" />
        </ToolbarButton>
      )}
      {onDownload && onShare && (
        <ToolbarButton
          label={actionLabels.share}
          onClick={stopAndRun(onShare)}
          disabled={isDownloading}
        >
          <ShareIcon className="tw-size-4" aria-hidden="true" />
        </ToolbarButton>
      )}
    </div>
  );
}

export function ExpandedMediaToolbar({
  onOpen,
  onDownload,
  onShare,
  onFullscreen,
  onClose,
  openLabel,
  isDownloading,
  fullscreenTargetAvailable,
  labels,
  children,
}: {
  readonly onOpen?: (() => void) | undefined;
  readonly onDownload: () => void;
  /** Opens the share panel in phone apps whose download saves the file. */
  readonly onShare?: (() => void) | undefined;
  readonly onFullscreen?: (() => void) | undefined;
  readonly onClose: () => void;
  readonly openLabel?: string | undefined;
  readonly isDownloading: boolean;
  readonly fullscreenTargetAvailable?: boolean | undefined;
  readonly labels?: MediaActionLabels | undefined;
  readonly children?: React.ReactNode;
}) {
  const actionLabels = useMediaActionLabels(labels, Boolean(onShare));
  const supportsFullScreen = useFullScreenSupported();
  const canFullscreen =
    Boolean(onFullscreen) &&
    Boolean(fullscreenTargetAvailable) &&
    supportsFullScreen;

  return (
    <div className="tw-fixed tw-right-4 tw-top-3 tw-z-[1102] tw-flex tw-items-center tw-gap-x-3 tw-pt-[env(safe-area-inset-top,0px)]">
      <div className="tw-flex tw-overflow-hidden tw-rounded-xl tw-bg-iron-900/95 tw-shadow-lg tw-shadow-black/30 tw-ring-1 tw-ring-inset tw-ring-iron-700/70 tw-backdrop-blur">
        {children}
        {canFullscreen && (
          <ToolbarButton
            label={actionLabels.fullscreen}
            onClick={stopAndRun(onFullscreen!)}
          >
            <ArrowsPointingOutIcon className="tw-size-5" aria-hidden="true" />
          </ToolbarButton>
        )}
        {onOpen && openLabel && (
          <ToolbarButton label={openLabel} onClick={stopAndRun(onOpen)}>
            <ArrowTopRightOnSquareIcon
              className="tw-size-5"
              aria-hidden="true"
            />
          </ToolbarButton>
        )}
        <ToolbarButton
          label={
            isDownloading ? actionLabels.downloading : actionLabels.download
          }
          onClick={stopAndRun(onDownload)}
          disabled={isDownloading}
        >
          <ArrowDownTrayIcon className="tw-size-5" aria-hidden="true" />
        </ToolbarButton>
        {onShare && (
          <ToolbarButton
            label={actionLabels.share}
            onClick={stopAndRun(onShare)}
            disabled={isDownloading}
          >
            <ShareIcon className="tw-size-5" aria-hidden="true" />
          </ToolbarButton>
        )}
      </div>
      <button
        type="button"
        aria-label={actionLabels.close}
        title={actionLabels.close}
        onClick={stopAndRun(onClose)}
        className="tw-inline-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-900/95 tw-text-iron-100 tw-shadow-lg tw-shadow-black/30 tw-ring-1 tw-ring-inset tw-ring-iron-700/70 tw-backdrop-blur tw-transition tw-duration-200 desktop-hover:hover:tw-bg-iron-700"
      >
        <XMarkIcon className="tw-size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
