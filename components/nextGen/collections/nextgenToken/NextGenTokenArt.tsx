"use client";

import "@/i18n/namespaces/nextgen-gallery";
import {
  faDownload,
  faExternalLink,
  faMaximize,
  faMinusSquare,
  faPlayCircle,
  faPlusSquare,
  faRefresh,
  faShareNodes,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "react-tooltip";
import type { NextGenCollection, NextGenToken } from "@/entities/INextgen";
import { Spinner } from "@/components/dotLoader/DotLoader";
import ArtworkShareButton from "@/components/artwork-share/ArtworkShareButton";
import { openUrlInNewTab } from "@/helpers/open-url.helpers";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import useDownloader from "@/hooks/useDownloader";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import useCapacitor from "@/hooks/useCapacitor";
import { formatNumber } from "@/i18n/format";
import "@/i18n/namespaces/profile-cms-studio";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import { isShareCancelError } from "@/utils/error";
import Lightbulb from "./Lightbulb";
import {
  NextGenTokenDownloadDropdownItem,
  Resolution,
} from "./NextGenTokenDownload";
import { NextGenTokenImage, get16KUrl, get8KUrl } from "./NextGenTokenImage";
import NextGenZoomableImage, {
  MAX_ZOOM_SCALE,
  MIN_ZOOM_SCALE,
} from "./NextGenZoomableImage";

interface Props {
  collection: NextGenCollection;
  token: NextGenToken;
}

enum Mode {
  LIVE = "Live",
  IMAGE = "Image",
  HIGH_RES = "High Res",
}

const BODY_SCROLL_LOCK_CLASS = "tw-overflow-hidden";
const ROOT_OVERSCROLL_LOCK_CLASS = "tw-overscroll-none";

function NextGenTokenArtImage(
  props: Readonly<{
    token: NextGenToken;
    mode: Mode;
    is_fullscreen: boolean;
    zoom_scale: number;
    setZoomScale: (scale: number) => void;
    onImageLoaded: () => void;
  }>
) {
  if (props.mode === Mode.HIGH_RES) {
    return (
      <NextGenZoomableImage
        token={props.token}
        is_fullscreen={props.is_fullscreen}
        zoom_scale={props.zoom_scale}
        setZoomScale={props.setZoomScale}
        maintain_aspect_ratio={false}
        onImageLoaded={props.onImageLoaded}
      />
    );
  }

  return (
    <NextGenTokenImage
      token={props.token}
      show_original
      hide_info={true}
      hide_link={true}
      show_animation={props.mode === Mode.LIVE}
      is_fullscreen={props.is_fullscreen}
      token_art={true}
    />
  );
}

function showArtworkDialog(panel: HTMLDialogElement | HTMLDivElement | null) {
  if (panel instanceof HTMLDialogElement && !panel.open) panel.showModal();
}

export default function NextGenTokenArt(props: Readonly<Props>) {
  const hasHydrated = useHasHydrated();
  const isMobileDevice = useIsMobileDevice();
  const locale = useBrowserLocale();
  const downloader = useDownloader();
  const { isCapacitor } = useCapacitor();
  // The phone apps hand the image to the system share panel, unless they
  // save to the device; those download for real and offer Share as well.
  const downloadLabels =
    isCapacitor && !downloader.canSaveToDevice
      ? {
          button: t(locale, "media.saveOrShare"),
          tooltip: t(locale, "media.saveOrShare"),
          options: t(locale, "nextgen.token.saveOrShareOptions"),
        }
      : {
          button: t(locale, "nextgen.token.downloadImage"),
          tooltip: t(locale, "media.download"),
          options: t(locale, "nextgen.token.downloadImageOptions"),
        };
  const shareLabels = {
    button: t(locale, "saveToDevice.shareTokenImage"),
    tooltip: t(locale, "saveToDevice.share"),
    options: t(locale, "saveToDevice.shareTokenImageOptions"),
  };
  const [mode, setMode] = useState<Mode>(Mode.IMAGE);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [fullscreenFailed, setFullscreenFailed] = useState(false);
  const [showBlackbox, setShowBlackbox] = useState<boolean>(false);
  const [showLightbox, setShowLightbox] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<"download" | "share" | null>(null);

  const [zoomScale, setZoomScale] = useState(1);
  const [showZoomControls, setShowZoomControls] = useState(false);

  const blackTrigger = useRef<HTMLButtonElement>(null);
  const lightTrigger = useRef<HTMLButtonElement>(null);
  const returnTrigger = useRef<"black" | "light" | null>(null);
  const tokenImageRef = useRef<HTMLDivElement>(null);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowLightbox(false);
        setShowBlackbox(false);
        setOpenMenu(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    const handleClick = (event: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        event.target instanceof Node &&
        !downloadMenuRef.current.contains(event.target)
      ) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("mousedown", handleClick);

    const handleFullscreenChange = () => {
      setFullscreenFailed(false);
      if (document.fullscreenElement === tokenImageRef.current) {
        setIsFullScreen(true);
      } else {
        setIsFullScreen(false);
      }
    };
    window.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("mousedown", handleClick);
    };
  }, []);

  useEffect(() => {
    if (!showLightbox && !showBlackbox) {
      // The inline controls remount when the viewer leaves the portal.
      const target = returnTrigger.current;
      returnTrigger.current = null;
      if (target) {
        const trigger = target === "black" ? blackTrigger : lightTrigger;
        trigger.current?.focus({ preventScroll: true });
      }
      return;
    }

    const bodyWasLocked = document.body.classList.contains(
      BODY_SCROLL_LOCK_CLASS
    );
    const rootWasLocked = document.documentElement.classList.contains(
      BODY_SCROLL_LOCK_CLASS
    );
    const rootOverscrollWasLocked = document.documentElement.classList.contains(
      ROOT_OVERSCROLL_LOCK_CLASS
    );
    document.body.classList.add(BODY_SCROLL_LOCK_CLASS);
    document.documentElement.classList.add(
      BODY_SCROLL_LOCK_CLASS,
      ROOT_OVERSCROLL_LOCK_CLASS
    );

    return () => {
      if (!bodyWasLocked) {
        document.body.classList.remove(BODY_SCROLL_LOCK_CLASS);
      }
      if (!rootWasLocked) {
        document.documentElement.classList.remove(BODY_SCROLL_LOCK_CLASS);
      }
      if (!rootOverscrollWasLocked) {
        document.documentElement.classList.remove(ROOT_OVERSCROLL_LOCK_CLASS);
      }
    };
  }, [showLightbox, showBlackbox]);

  const iconButtonClassName =
    "tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-iron-300 tw-transition hover:tw-bg-white/10 hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-40";

  const resolutionButtonClassName = (isSelected: boolean) =>
    `tw-inline-flex tw-min-h-9 tw-min-w-11 tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-px-2.5 tw-py-1.5 tw-text-sm tw-font-semibold tw-transition focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${
      isSelected
        ? "tw-border-white tw-bg-white tw-text-iron-950"
        : "tw-border-white/10 tw-bg-iron-900 tw-text-iron-200 hover:tw-bg-iron-800 hover:tw-text-white"
    }`;

  function getCurrentHref() {
    if (mode === Mode.LIVE) {
      return props.token.animation_url ?? props.token.generator?.html;
    }
    if (mode === Mode.HIGH_RES) {
      if (isMobileDevice) {
        return get8KUrl(props.token.id);
      }
      return get16KUrl(props.token.id);
    }
    return props.token.image_url;
  }

  const handleScaleDown = () => {
    setZoomScale(Math.max(zoomScale - 1, MIN_ZOOM_SCALE));
  };

  const handleScaleUp = () => {
    setZoomScale(Math.min(zoomScale + 1, MAX_ZOOM_SCALE));
  };

  const selectMode = (nextMode: Mode) => {
    setMode(nextMode);
    setShowZoomControls(false);
  };

  function printModeIcons() {
    return (
      <div className="tw-flex tw-w-full tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        <div className="tw-flex tw-items-center tw-gap-2">
          <button
            type="button"
            aria-pressed={mode === Mode.IMAGE}
            className={resolutionButtonClassName(mode === Mode.IMAGE)}
            onClick={() => selectMode(Mode.IMAGE)}
          >
            2K
          </button>
          <button
            type="button"
            aria-pressed={mode === Mode.HIGH_RES}
            className={resolutionButtonClassName(mode === Mode.HIGH_RES)}
            onClick={() => selectMode(Mode.HIGH_RES)}
          >
            {isMobileDevice ? "8K" : "16K"}
          </button>
          <button
            type="button"
            aria-label={t(locale, "nextgenGallery.token.liveMode")}
            aria-pressed={mode === Mode.LIVE}
            className={`${iconButtonClassName} ${
              mode === Mode.LIVE ? "tw-bg-white tw-text-iron-950" : ""
            }`}
            onClick={() => selectMode(Mode.LIVE)}
            data-tooltip-id={`live-tooltip-${props.token.id}`}
          >
            <FontAwesomeIcon
              className="tw-h-5 tw-w-5"
              icon={faPlayCircle}
              aria-hidden
            />
          </button>
          <Tooltip
            id={`live-tooltip-${props.token.id}`}
            place="bottom"
            className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
          >
            {t(locale, "nextgenGallery.token.liveTooltip")}
          </Tooltip>
        </div>
        {mode === Mode.HIGH_RES && (
          <div className="tw-order-3 tw-flex tw-w-full tw-items-center tw-justify-center tw-gap-2 sm:tw-order-none sm:tw-w-auto">
            {showZoomControls && (
              <>
                <button
                  type="button"
                  aria-label={t(locale, "profileCms.art.zoomOut")}
                  className={iconButtonClassName}
                  disabled={zoomScale === MIN_ZOOM_SCALE}
                  onClick={handleScaleDown}
                >
                  <FontAwesomeIcon
                    className="tw-h-5 tw-w-5"
                    icon={faMinusSquare}
                    aria-hidden
                  />
                </button>
                <span className="tw-select-none tw-text-sm tw-text-iron-300">
                  {t(locale, "nextgenGallery.collection.scale", {
                    scale: formatNumber(locale, zoomScale),
                  })}
                </span>
                <button
                  type="button"
                  aria-label={t(locale, "profileCms.art.zoomIn")}
                  className={iconButtonClassName}
                  disabled={zoomScale === MAX_ZOOM_SCALE}
                  onClick={handleScaleUp}
                >
                  <FontAwesomeIcon
                    className="tw-h-5 tw-w-5"
                    icon={faPlusSquare}
                    aria-hidden
                  />
                </button>
                <button
                  type="button"
                  aria-label={t(locale, "profileCms.art.resetZoom")}
                  className={iconButtonClassName}
                  disabled={zoomScale === MIN_ZOOM_SCALE}
                  onClick={() => setZoomScale(MIN_ZOOM_SCALE)}
                >
                  <FontAwesomeIcon
                    className="tw-h-5 tw-w-5"
                    icon={faRefresh}
                    aria-hidden
                  />
                </button>
              </>
            )}
          </div>
        )}
        <div className="tw-ml-auto tw-flex tw-items-center tw-gap-0.5 tw-rounded-lg tw-bg-black/25 tw-p-1">
          <button
            type="button"
            aria-label={t(locale, "nextgenGallery.token.openBlackbox")}
            disabled={!hasHydrated}
            className={iconButtonClassName}
            ref={blackTrigger}
            onClick={() => {
              returnTrigger.current = "black";
              setShowBlackbox(true);
            }}
          >
            <Lightbulb mode="black" className="tw-h-5 tw-w-5 tw-fill-current" />
          </button>
          <button
            type="button"
            aria-label={t(locale, "nextgenGallery.token.openLightbox")}
            disabled={!hasHydrated}
            className={iconButtonClassName}
            ref={lightTrigger}
            onClick={() => {
              returnTrigger.current = "light";
              setShowLightbox(true);
            }}
          >
            <Lightbulb mode="light" className="tw-h-5 tw-w-5 tw-fill-current" />
          </button>
          <div className="tw-relative tw-flex" ref={downloadMenuRef}>
            <button
              type="button"
              className={iconButtonClassName}
              aria-haspopup="true"
              aria-expanded={openMenu === "download"}
              aria-label={downloadLabels.button}
              aria-busy={downloader.isInProgress}
              disabled={downloader.isInProgress}
              onClick={() =>
                setOpenMenu((open) => (open === "download" ? null : "download"))
              }
            >
              {downloader.isInProgress ? (
                <Spinner dimension={20} />
              ) : (
                <FontAwesomeIcon
                  className="tw-h-5 tw-w-5"
                  icon={faDownload}
                  data-tooltip-id={`download-tooltip-${props.token.id}`}
                />
              )}
            </button>
            <Tooltip
              id={`download-tooltip-${props.token.id}`}
              place="bottom"
              className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
            >
              {downloadLabels.tooltip}
            </Tooltip>
            {downloader.canSaveToDevice && (
              <>
                <button
                  type="button"
                  className={iconButtonClassName}
                  aria-haspopup="true"
                  aria-expanded={openMenu === "share"}
                  aria-label={shareLabels.button}
                  disabled={downloader.isInProgress}
                  onClick={() =>
                    setOpenMenu((open) => (open === "share" ? null : "share"))
                  }
                >
                  <FontAwesomeIcon
                    className="tw-h-5 tw-w-5"
                    icon={faShareNodes}
                    data-tooltip-id={`share-tooltip-${props.token.id}`}
                  />
                </button>
                <Tooltip
                  id={`share-tooltip-${props.token.id}`}
                  place="bottom"
                  className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
                >
                  {shareLabels.tooltip}
                </Tooltip>
              </>
            )}
            {openMenu !== null && (
              <ul
                aria-label={
                  openMenu === "share"
                    ? shareLabels.options
                    : downloadLabels.options
                }
                className="tw-absolute tw-right-0 tw-top-full tw-z-50 tw-mt-2 tw-min-w-[180px] tw-list-none tw-rounded-lg tw-bg-iron-900 tw-p-1 tw-shadow-lg tw-ring-1 tw-ring-white/10"
              >
                {Object.values(Resolution)
                  .filter(
                    (r) =>
                      ![Resolution["0.5K"], Resolution.Thumbnail].includes(r)
                  )
                  .map((resolution) => (
                    <NextGenTokenDownloadDropdownItem
                      resolution={resolution}
                      token={props.token}
                      key={resolution}
                      download={
                        openMenu === "share"
                          ? downloader.share
                          : downloader.download
                      }
                      onSelect={() => setOpenMenu(null)}
                    />
                  ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            aria-label={t(locale, "nextgenGallery.token.openImageNewTab")}
            className={iconButtonClassName}
            onClick={() => {
              openUrlInNewTab(getCurrentHref());
            }}
            data-tooltip-id={`external-tooltip-${props.token.id}`}
          >
            <FontAwesomeIcon
              className="tw-h-5 tw-w-5"
              icon={faExternalLink}
              aria-hidden
            />
          </button>
          <Tooltip
            id={`external-tooltip-${props.token.id}`}
            place="bottom"
            className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
          >
            {t(locale, "media.openInNewTab")}
          </Tooltip>
          <button
            type="button"
            aria-label={t(locale, "nextgenGallery.token.toggleFullscreen")}
            className={iconButtonClassName}
            onClick={() => {
              void toggleFullScreen();
            }}
            data-tooltip-id={`fullscreen-tooltip-${props.token.id}`}
          >
            <FontAwesomeIcon
              className="tw-h-5 tw-w-5"
              icon={faMaximize}
              aria-hidden
            />
          </button>
          <Tooltip
            id={`fullscreen-tooltip-${props.token.id}`}
            place="bottom"
            className="!tw-bg-iron-900 !tw-px-2 !tw-py-1 !tw-text-white"
          >
            {t(locale, "profileCms.art.fullscreen")}
          </Tooltip>
          <ArtworkShareButton
            artwork={{
              kind: "nextgen",
              tokenId: props.token.id,
              title: props.token.name,
              artist: props.collection.artist,
              collection: props.collection.name,
            }}
          />
        </div>
      </div>
    );
  }

  const toggleFullScreen = async () => {
    const panel = tokenImageRef.current;
    if (!panel) return;
    setFullscreenFailed(false);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await panel.requestFullscreen();
      }
    } catch {
      setFullscreenFailed(true);
    }
  };

  const isBoxOpen = showLightbox || showBlackbox;
  const viewerName = showLightbox
    ? t(locale, "nextgenGallery.collection.lightbox", {
        token: props.token.name,
      })
    : t(locale, "nextgenGallery.collection.blackbox", {
        token: props.token.name,
      });
  const viewerBackgroundClassName = showLightbox
    ? "tw-bg-iron-50"
    : "tw-bg-black";
  const ArtworkPanel = isBoxOpen ? "dialog" : "div";
  const artworkPanelClassName = isBoxOpen
    ? `tailwind-scope tw-fixed tw-inset-0 tw-z-[2147483647] tw-m-0 tw-flex tw-h-[100dvh] tw-max-h-none tw-w-screen tw-max-w-none tw-items-center tw-justify-center tw-overflow-hidden tw-border-0 tw-p-4 ${viewerBackgroundClassName}`
    : "tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80";
  const artworkPanelDialogProps = isBoxOpen
    ? {
        ref: showArtworkDialog,
        onCancel: () => {
          setShowLightbox(false);
          setShowBlackbox(false);
        },
        "aria-modal": true as const,
        "aria-label": viewerName,
      }
    : {};

  const artworkPanel = (
    <ArtworkPanel
      {...artworkPanelDialogProps}
      className={artworkPanelClassName}
      onMouseDown={(event) => {
        if (!isBoxOpen) {
          return;
        }
        const target = event.target;
        if (
          target instanceof Element &&
          !target.closest("img, iframe, button")
        ) {
          setShowLightbox(false);
          setShowBlackbox(false);
        }
      }}
    >
      {isBoxOpen && (
        <button
          autoFocus
          type="button"
          aria-label={
            showLightbox
              ? t(locale, "nextgenGallery.collection.closeLightbox")
              : t(locale, "nextgenGallery.collection.closeBlackbox")
          }
          onClick={() => {
            setShowLightbox(false);
            setShowBlackbox(false);
          }}
          className={`tw-absolute tw-right-4 tw-top-4 tw-z-10 tw-inline-flex tw-h-11 tw-w-11 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${
            showLightbox
              ? "tw-border-black/10 tw-bg-black/10 tw-text-black hover:tw-bg-black/20"
              : "tw-border-white/15 tw-bg-white/10 tw-text-white hover:tw-bg-white/20"
          }`}
        >
          <FontAwesomeIcon
            icon={faXmark}
            className="tw-h-5 tw-w-5"
            aria-hidden="true"
          />
        </button>
      )}
      <div
        className={
          isBoxOpen
            ? "tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center tw-overflow-hidden"
            : "tw-relative tw-w-full tw-overflow-hidden tw-rounded-t-xl tw-bg-black tw-p-3 sm:tw-p-5"
        }
        ref={tokenImageRef}
      >
        <NextGenTokenArtImage
          token={props.token}
          mode={mode}
          is_fullscreen={isFullScreen || isBoxOpen}
          zoom_scale={zoomScale}
          setZoomScale={setZoomScale}
          onImageLoaded={() => {
            setShowZoomControls(true);
          }}
        />
      </div>
      {!isBoxOpen && (
        <div className="tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-p-3 sm:tw-px-4">
          {printModeIcons()}
        </div>
      )}
    </ArtworkPanel>
  );

  return (
    <div className="tw-w-full">
      {isBoxOpen ? createPortal(artworkPanel, document.body) : artworkPanel}
      {fullscreenFailed && (
        <p role="alert" className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-error">
          {t(locale, "nextgenGallery.collection.fullscreenError")}
        </p>
      )}
      {downloader.error &&
        !isShareCancelError(downloader.error.errorMessage) && (
          <p role="alert" className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-error">
            {t(locale, "artworkShare.downloadError")}
          </p>
        )}

      {mode === Mode.LIVE && (
        <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "nextgenGallery.collection.liveHint", {
            resolution: "2K",
          })}
        </p>
      )}
    </div>
  );
}
