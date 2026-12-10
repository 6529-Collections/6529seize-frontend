"use client";

import {
  DropImagePreview,
  getDropImagePreviewSources,
  getGiphyVideoPreviewSources,
} from "./DropImagePreview";
import { GiphyPlaybackToggle, GiphyVideoPreview } from "./GiphyVideoPreview";
import {
  GifPreviewLoadingIndicator,
  type GifPreviewLoadingLayout,
} from "./GifPreviewLoadingIndicator";
import { isGifImageUrl } from "@/helpers/gif-preview.helpers";
import Button from "@/components/utils/button/Button";
import { useDropImageGallery } from "@/components/drops/view/part/DropImageGalleryProvider";
import { ImageScale } from "@/helpers/image.helpers";
import useCapacitor from "@/hooks/useCapacitor";
import { useInView } from "@/hooks/useInView";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import React, { useCallback, useRef, useState } from "react";
import { useContainedImageBoundsStyle } from "./containedImageBounds";
import { ImagePreviewLoading } from "./ImagePreviewLoading";
import { InlineMediaActions } from "./MediaActionToolbar";
import { LazyImageMediaModal } from "./LazyImageMediaModal";
import { requestCenteredImageFullscreen } from "./requestCenteredImageFullscreen";
import type { MediaLoadStrategy } from "./mediaLoadStrategy";
import { useMediaActions } from "./useMediaActions";
import Image from "next/image";
import { resolveIpfsUrlSync } from "@/components/ipfs/IPFSContext";
import { rememberMediaAspectRatio } from "./mediaAspectRatioCache";
import { useLocalImagePreviewSource } from "./LocalImagePreviewContext";
import { ImageQualityToggle } from "./ImageQualityToggle";
import {
  useOriginalImage,
  type OriginalImageQuality,
} from "./useOriginalImage";

const INTRINSIC_IMAGE_RESERVED_ASPECT_RATIO = "16 / 9";
const INTRINSIC_IMAGE_MAX_HEIGHT = "16rem";

function OriginalImageLoadingIndicator({ isGif }: { readonly isGif: boolean }) {
  const label = t(
    DEFAULT_LOCALE,
    isGif ? "drop.media.loadingOriginalGif" : "drop.media.loadingOriginalImage"
  );
  return (
    <output
      aria-label={label}
      className="tw-pointer-events-none tw-absolute tw-left-1/2 tw-top-1/2 tw-z-30 -tw-translate-x-1/2 -tw-translate-y-1/2 tw-rounded-lg tw-bg-iron-950/90 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-100"
    >
      {label}
    </output>
  );
}

function getAutomaticGifFallback({
  enabled,
  preferGifPoster,
  canToggleOriginal,
  isGif,
  requestAutomatically,
}: {
  readonly enabled: boolean;
  readonly preferGifPoster: boolean;
  readonly canToggleOriginal: boolean;
  readonly isGif: boolean;
  readonly requestAutomatically: () => void;
}) {
  return enabled && !preferGifPoster && canToggleOriginal && isGif
    ? requestAutomatically
    : undefined;
}

// Giphy GIFs play from their MP4 rendition. The pause control lives in the
// interaction layer, so a drop without one keeps the GIF path, as do local
// upload previews and a video that already failed.
function getInlineGiphyVideo({
  src,
  videoFailed,
  hasLocalSource,
  disableModal,
}: {
  readonly src: string;
  readonly videoFailed: boolean;
  readonly hasLocalSource: boolean;
  readonly disableModal: boolean;
}) {
  if (videoFailed || hasLocalSource || disableModal) {
    return null;
  }
  return getGiphyVideoPreviewSources(src);
}

// A caller's description names the media however it renders.
function getMediaAlt(altOverride: string | undefined) {
  return {
    imageAlt: altOverride ?? t(DEFAULT_LOCALE, "drop.media.alt"),
    videoAlt: altOverride ?? t(DEFAULT_LOCALE, "drop.media.gifAnimationAlt"),
  };
}

function getImageLoadingState({
  loaded,
  unavailable,
  quality,
  canToggleOriginal,
  isGif,
  imageLoadingLayout,
}: {
  readonly loaded: boolean;
  readonly unavailable: boolean;
  readonly quality: Pick<OriginalImageQuality, "loading" | "showingOriginal">;
  readonly canToggleOriginal: boolean;
  readonly isGif: boolean;
  readonly imageLoadingLayout: GifPreviewLoadingLayout;
}) {
  const continuousGifLoading =
    isGif && imageLoadingLayout === "artwork" && canToggleOriginal;
  const loadingOriginal = continuousGifLoading && quality.loading;
  const hideUnavailable = loadingOriginal && unavailable;
  return {
    continuousGifLoading,
    showLoading:
      !quality.showingOriginal &&
      (loadingOriginal || (!loaded && !unavailable)),
    hideUnavailable,
    hidePreview:
      (quality.showingOriginal && canToggleOriginal) || hideUnavailable,
  };
}

function DropImageContent({
  src,
  alt,
  imageScale,
  retryTick,
  imgRef,
  loaded,
  intrinsicHeight,
  loadStrategy,
  resolvedObjectPosition,
  handleImageLoad,
  handleIntrinsicImageError,
  handleError,
  preferHighQualityImage,
  allowOriginalGif,
  preferGifPoster,
  onAnimatedPreviewUnavailable,
}: {
  readonly src: string;
  readonly alt: string;
  readonly imageScale: ImageScale;
  readonly retryTick: number;
  readonly imgRef: React.RefObject<HTMLImageElement | null>;
  readonly loaded: boolean;
  readonly intrinsicHeight: boolean;
  readonly loadStrategy: MediaLoadStrategy;
  readonly resolvedObjectPosition: string;
  readonly handleImageLoad: () => void;
  readonly handleIntrinsicImageError: () => void;
  readonly handleError: () => void;
  readonly preferHighQualityImage: boolean;
  readonly allowOriginalGif: boolean;
  readonly preferGifPoster: boolean;
  readonly onAnimatedPreviewUnavailable?: (() => void) | undefined;
}) {
  const [aspectRatio, setAspectRatio] = useState<string | undefined>();
  const imageClassName = `${
    intrinsicHeight
      ? "tw-max-h-64 tw-max-w-full"
      : "tw-max-h-full tw-max-w-full"
  } ${loaded ? "tw-opacity-100" : "tw-opacity-0"}`;

  const handleIntrinsicImageLoad = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
      const { naturalHeight, naturalWidth } = event.currentTarget;

      if (naturalHeight > 0 && naturalWidth > 0) {
        setAspectRatio(`${naturalWidth} / ${naturalHeight}`);
      }

      handleImageLoad();
    },
    [handleImageLoad]
  );

  return intrinsicHeight ? (
    <span
      className={`tw-relative tw-block tw-min-h-40 tw-w-full tw-max-w-full tw-overflow-hidden ${isGifImageUrl(src) ? "" : "tw-bg-iron-900/40"}`}
      style={{
        aspectRatio: aspectRatio ?? INTRINSIC_IMAGE_RESERVED_ASPECT_RATIO,
        maxHeight: INTRINSIC_IMAGE_MAX_HEIGHT,
      }}
    >
      {/* Drop media can come from hosts outside next.config.ts image remotePatterns. */}
      <DropImagePreview
        key={retryTick}
        ref={imgRef}
        originalSrc={src}
        imageScale={imageScale}
        preferHighQuality={preferHighQualityImage}
        allowOriginalGif={allowOriginalGif}
        onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
        alt={alt}
        fill
        loading={loadStrategy === "eager" ? "eager" : undefined}
        sizes="(max-width: 768px) 100vw, 768px"
        className={`tw-object-contain ${imageClassName}`}
        style={{ objectPosition: resolvedObjectPosition }}
        onLoad={handleIntrinsicImageLoad}
        onError={handleIntrinsicImageError}
      />
    </span>
  ) : (
    <DropImagePreview
      key={retryTick}
      ref={imgRef}
      originalSrc={src}
      imageScale={imageScale}
      preferHighQuality={preferHighQualityImage}
      allowOriginalGif={allowOriginalGif}
      preferGifPoster={preferGifPoster}
      onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
      alt={alt}
      fill
      loading={loadStrategy === "eager" ? "eager" : undefined}
      sizes={
        preferHighQualityImage
          ? "(max-width: 1024px) 100vw, 896px"
          : "(max-width: 768px) 100vw, 768px"
      }
      className={imageClassName}
      style={{
        objectFit: "contain",
        objectPosition: resolvedObjectPosition,
      }}
      onLoad={handleImageLoad}
      onError={handleError}
    />
  );
}

function ImageInteractionLayer({
  actions,
  boundsStyle,
  label,
  onClick,
  triggerRef,
}: {
  readonly triggerRef: React.RefObject<HTMLButtonElement | null>;
  readonly actions: React.ReactNode;
  readonly boundsStyle: React.CSSProperties | null;
  readonly label: string;
  readonly onClick: React.MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <div
      className="tw-group/media tw-pointer-events-none tw-absolute tw-z-20"
      style={boundsStyle ?? { inset: 0 }}
    >
      <button
        type="button"
        ref={triggerRef}
        className="tw-pointer-events-auto tw-absolute tw-inset-0 tw-z-10 tw-cursor-zoom-in tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-shadow-[0_0_0_4px_rgba(0,0,0,0.72)] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-white"
        onClick={onClick}
        aria-label={label}
      />
      {actions}
    </div>
  );
}

type DropListItemContentMediaImageProps = {
  readonly src: string;
  readonly downloadFileName?: string | undefined;
  readonly mimeType?: string | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly alt?: string | undefined;
  readonly openPreviewLabel?: string | undefined;
  readonly maxRetries?: number | undefined;
  readonly isCompetitionDrop?: boolean | undefined;
  readonly disableModal?: boolean | undefined;
  readonly imageObjectPosition?: string | undefined;
  readonly imageScale?: ImageScale | undefined;
  readonly loadStrategy?: MediaLoadStrategy | undefined;
  readonly intrinsicHeight?: boolean | undefined;
  readonly galleryItemId?: string | undefined;
  readonly showOriginalQualityToggle?: boolean | undefined;
  readonly preferHighQualityImage?: boolean | undefined;
  readonly autoAnimateGif?: boolean | undefined;
  readonly preferGifPoster?: boolean | undefined;
  readonly imageLoadingLayout?: GifPreviewLoadingLayout | undefined;
};

function DropListItemContentMediaImage({
  src,
  imageScale = ImageScale.AUTOx450,
  ...props
}: DropListItemContentMediaImageProps) {
  return (
    <DropListItemContentMediaImageContent
      key={`${src}:${imageScale}`}
      src={src}
      imageScale={imageScale}
      {...props}
    />
  );
}

function DropListItemContentMediaImageContent({
  src,
  alt: altOverride,
  downloadFileName = "image",
  mimeType = "image",
  onRetry,
  openPreviewLabel = t(DEFAULT_LOCALE, "drop.media.openPreview"),
  maxRetries = 0,
  isCompetitionDrop = false,
  disableModal = false,
  imageObjectPosition,
  imageScale,
  loadStrategy = "in-view",
  intrinsicHeight = false,
  galleryItemId,
  showOriginalQualityToggle = false,
  preferHighQualityImage = false,
  autoAnimateGif = false,
  preferGifPoster = false,
  imageLoadingLayout = "inline",
}: DropListItemContentMediaImageProps & { readonly imageScale: ImageScale }) {
  const { imageAlt: alt, videoAlt } = getMediaAlt(altOverride);
  const [ref, inView] = useInView<HTMLDivElement>();
  const [loaded, setLoaded] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [errorCount, setErrorCount] = useState(0);
  const [retryTick, setRetryTick] = useState(0);
  const { isCapacitor } = useCapacitor();
  const imageGallery = useDropImageGallery();
  const quality = useOriginalImage(src, showOriginalQualityToggle);
  const canToggleOriginal =
    showOriginalQualityToggle && quality.canViewOriginal;
  const isGif = isGifImageUrl(src);
  const onAnimatedPreviewUnavailable = getAutomaticGifFallback({
    enabled: autoAnimateGif,
    preferGifPoster,
    canToggleOriginal,
    isGif,
    requestAutomatically: quality.requestAutomatically,
  });

  const imageFrameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const originalImgRef = useRef<HTMLImageElement>(null);
  const modalImageRef = useRef<HTMLImageElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const localSource = useLocalImagePreviewSource(src);
  const giphyVideo = getInlineGiphyVideo({
    src,
    videoFailed,
    hasLocalSource: Boolean(localSource),
    disableModal,
  });
  const usesGiphyVideo = giphyVideo !== null;
  const { downloadMedia, shareMedia, isDownloading, openLabel, openMedia } =
    useMediaActions({
      url: src,
      fallbackFileName: downloadFileName,
      dialogTitle: t(DEFAULT_LOCALE, "drop.media.saveDialogTitle"),
      mimeType,
    });

  const handleImageLoad = useCallback(() => {
    setLoaded(true);
    if (preferGifPoster) setErrorCount(0);
  }, [preferGifPoster]);

  const handleError = useCallback(() => {
    if (errorCount >= maxRetries) {
      setErrorCount(maxRetries + 1);
      return;
    }
    const delay = 500 * 2 ** errorCount; // 0.5s, 1s, 2s …
    setTimeout(() => {
      setErrorCount((count) => count + 1);
      setRetryTick((tick) => tick + 1); // changes key -> reload
    }, delay);
  }, [errorCount, maxRetries]);

  const handleVideoError = () => {
    setLoaded(false);
    setVideoFailed(true);
    setVideoPlaying(false);
  };

  const manualRetry = () => {
    onRetry?.();
    setErrorCount(0);
    setLoaded(false);
    setVideoFailed(false);
    setVideoPlaying(false);
    setRetryTick((tick) => tick + 1);
  };

  const openModal = useCallback(() => {
    if (disableModal) {
      return;
    }

    if (
      !showOriginalQualityToggle &&
      galleryItemId &&
      imageGallery?.openImage(galleryItemId)
    ) {
      return;
    }

    setIsModalOpen(true);
  }, [disableModal, galleryItemId, imageGallery, showOriginalQualityToggle]);

  const handleImageClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (disableModal) {
        return;
      }
      event.stopPropagation();
      openModal();
    },
    [disableModal, openModal]
  );

  const handleCloseModal = useCallback(
    (
      event?:
        | React.MouseEvent<HTMLDivElement>
        | React.KeyboardEvent<HTMLDivElement>
        | React.MouseEvent<HTMLButtonElement>
    ) => {
      event?.stopPropagation();
      setIsModalOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    },
    []
  );

  const previewMediaRef = usesGiphyVideo ? videoRef : imgRef;
  const handleFullScreen = useCallback(() => {
    const fullscreenTarget =
      modalImageRef.current ??
      (quality.showingOriginal
        ? originalImgRef.current
        : previewMediaRef.current);
    if (fullscreenTarget) {
      requestCenteredImageFullscreen(fullscreenTarget);
    }
  }, [previewMediaRef, quality.showingOriginal]);

  const shouldLoadImage = loadStrategy === "eager" || inView;
  const previewSource =
    localSource ?? getDropImagePreviewSources(src, imageScale)[0];
  const unavailable = !previewSource || errorCount > maxRetries;
  const {
    continuousGifLoading,
    showLoading: showGifLoading,
    hideUnavailable: hideUnavailableGifPreview,
    hidePreview,
  } = getImageLoadingState({
    loaded,
    unavailable,
    quality,
    canToggleOriginal,
    isGif,
    imageLoadingLayout,
  });

  const resolvedObjectPosition =
    imageObjectPosition ?? (isCompetitionDrop ? "center" : "left top");
  const imageActionBoundsStyle = useContainedImageBoundsStyle({
    containerRef: imageFrameRef,
    imageRef: quality.showingOriginal ? originalImgRef : previewMediaRef,
    loaded: quality.showingOriginal || loaded,
    objectPosition: resolvedObjectPosition,
  });
  const handleIntrinsicImageError = useCallback(() => {
    handleError();
  }, [handleError]);

  return (
    <>
      <div
        ref={ref}
        className={`tw-relative tw-flex tw-w-full tw-items-center ${
          intrinsicHeight ? "tw-min-h-40" : "tw-h-full"
        } ${isCompetitionDrop ? "tw-justify-center" : ""}`}
      >
        {!loaded && !unavailable && !quality.showingOriginal && !isGif && (
          <ImagePreviewLoading />
        )}

        <div
          ref={imageFrameRef}
          className={`tw-relative ${
            intrinsicHeight ? "tw-w-full" : "tw-h-full tw-w-full"
          }`}
        >
          {shouldLoadImage && quality.requested && canToggleOriginal && (
            <Image
              ref={originalImgRef}
              src={resolveIpfsUrlSync(src)}
              alt={t(
                DEFAULT_LOCALE,
                isGif
                  ? "drop.media.originalGifAlt"
                  : "drop.media.originalImageAlt"
              )}
              fill
              sizes="(max-width: 768px) 100vw, 768px"
              unoptimized
              loading="eager"
              hidden={!quality.showingOriginal}
              style={{
                objectFit: "contain",
                objectPosition: resolvedObjectPosition,
              }}
              onLoad={quality.onLoad}
              onError={quality.onError}
            />
          )}
          {shouldLoadImage && (
            <span
              data-drop-image-content
              className={
                intrinsicHeight ? "tw-block" : "tw-absolute tw-inset-0"
              }
              hidden={hidePreview}
            >
              {giphyVideo ? (
                <GiphyVideoPreview
                  key={retryTick}
                  videoRef={videoRef}
                  videoSrc={giphyVideo.videoSrc}
                  posterSrc={giphyVideo.posterSrc}
                  alt={videoAlt}
                  fillContainer={!intrinsicHeight}
                  objectPosition={resolvedObjectPosition}
                  onLoad={() => {
                    const video = videoRef.current;
                    if (video) {
                      rememberMediaAspectRatio(
                        src,
                        video.videoWidth,
                        video.videoHeight
                      );
                    }
                    handleImageLoad();
                  }}
                  onError={handleVideoError}
                  onPlayingChange={setVideoPlaying}
                />
              ) : (
                <DropImageContent
                  src={src}
                  alt={alt}
                  imageScale={imageScale}
                  retryTick={retryTick}
                  imgRef={imgRef}
                  loaded={loaded}
                  intrinsicHeight={intrinsicHeight}
                  loadStrategy={loadStrategy}
                  resolvedObjectPosition={resolvedObjectPosition}
                  handleImageLoad={handleImageLoad}
                  handleIntrinsicImageError={handleIntrinsicImageError}
                  handleError={handleError}
                  preferHighQualityImage={preferHighQualityImage}
                  allowOriginalGif={!canToggleOriginal}
                  preferGifPoster={preferGifPoster}
                  onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
                />
              )}
            </span>
          )}
          {quality.loading &&
            canToggleOriginal &&
            !isModalOpen &&
            !continuousGifLoading && (
              <OriginalImageLoadingIndicator isGif={isGif} />
            )}
          {shouldLoadImage && showGifLoading && isGif && (
            <GifPreviewLoadingIndicator layout={imageLoadingLayout} />
          )}
          {preferGifPoster && unavailable && !quality.showingOriginal && (
            <output className="tw-pointer-events-none tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-bg-iron-900 tw-p-4 tw-text-center tw-text-sm tw-text-iron-400">
              {t(DEFAULT_LOCALE, "drop.media.previewUnavailable")}
            </output>
          )}
          {unavailable &&
            !quality.showingOriginal &&
            !disableModal &&
            !hideUnavailableGifPreview && (
              <div className="tw-absolute tw-bottom-3 tw-left-1/2 tw-z-30 -tw-translate-x-1/2">
                <Button
                  type="button"
                  variant="tertiary"
                  size="xs"
                  onClick={manualRetry}
                >
                  {t(DEFAULT_LOCALE, "drop.media.retry")}
                </Button>
              </div>
            )}
          {!disableModal && (
            <ImageInteractionLayer
              triggerRef={triggerRef}
              boundsStyle={imageActionBoundsStyle}
              label={openPreviewLabel}
              onClick={handleImageClick}
              actions={
                <>
                  {usesGiphyVideo && !quality.showingOriginal && (
                    <GiphyPlaybackToggle
                      videoRef={videoRef}
                      playing={videoPlaying}
                      autoHide={videoPlaying || !loaded}
                    />
                  )}
                  {(loaded || unavailable || canToggleOriginal) && (
                    <InlineMediaActions
                      variant="image"
                      onOpen={openMedia}
                      openLabel={openLabel}
                      onDownload={downloadMedia}
                      onShare={shareMedia}
                      isDownloading={isDownloading}
                      onFullscreen={handleFullScreen}
                      fullscreenTargetAvailable={
                        !isCapacitor && (loaded || quality.showingOriginal)
                      }
                      visibility={
                        unavailable || canToggleOriginal
                          ? "always"
                          : "desktop-hover"
                      }
                      className={
                        canToggleOriginal ? "tw-pointer-events-auto" : undefined
                      }
                    >
                      {canToggleOriginal && (
                        <ImageQualityToggle
                          showingOriginal={quality.requested}
                          failed={quality.failed}
                          onToggle={quality.toggle}
                          isGif={isGif}
                        />
                      )}
                    </InlineMediaActions>
                  )}
                </>
              }
            />
          )}
        </div>
      </div>
      {!disableModal && isModalOpen && (
        <LazyImageMediaModal
          src={src}
          imageRef={modalImageRef}
          onClose={() => handleCloseModal()}
          onCancelPending={() => setIsModalOpen(false)}
          onOpen={openMedia}
          openLabel={openLabel}
          onDownload={downloadMedia}
          onShare={shareMedia}
          isDownloading={isDownloading}
          onFullscreen={handleFullScreen}
          fullscreenTargetAvailable={!isCapacitor}
          originalQuality={canToggleOriginal ? quality : undefined}
          preferHighQualityPreview={preferHighQualityImage}
          preferGifPoster={preferGifPoster}
          onAnimatedPreviewUnavailable={onAnimatedPreviewUnavailable}
          videoAlt={altOverride}
        />
      )}
    </>
  );
}

export default React.memo(DropListItemContentMediaImage);
