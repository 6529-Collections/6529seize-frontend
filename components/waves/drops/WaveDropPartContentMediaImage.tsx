"use client";

import {
  DropImagePreview,
  getDropImagePreviewSources,
  getGiphyVideoPreviewSources,
  IMAGE_RETRY_QUERY_PARAM,
  isGuardedImageProxyUrl,
} from "@/components/drops/view/item/content/media/DropImagePreview";
import {
  probeDropMediaFailure,
  type DropMediaFailureKind,
} from "@/components/drops/view/item/content/media/dropMediaRetry";
import { GifPreviewLoadingIndicator } from "@/components/drops/view/item/content/media/GifPreviewLoadingIndicator";
import {
  GiphyPlaybackToggle,
  GiphyVideoPreview,
} from "@/components/drops/view/item/content/media/GiphyVideoPreview";
import { isGifImageUrl } from "@/helpers/gif-preview.helpers";
import Button from "@/components/utils/button/Button";
import {
  ImageMediaModal,
  requestCenteredImageFullscreen,
} from "@/components/drops/view/item/content/media/ImageMediaModal";
import { InlineMediaActions } from "@/components/drops/view/item/content/media/MediaActionToolbar";
import { useContainedImageBoundsStyle } from "@/components/drops/view/item/content/media/containedImageBounds";
import { useMediaActions } from "@/components/drops/view/item/content/media/useMediaActions";
import { useDropImageGallery } from "@/components/drops/view/part/DropImageGalleryProvider";
import { ImageScale } from "@/helpers/image.helpers";
import useCapacitor from "@/hooks/useCapacitor";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import React, {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";

const AUTO_RETRY_DELAY_MS = 1500;
// CloudFront ignores retry query parameters in its cache key and holds origin
// errors for 10 seconds. Wait past that window before retrying the same image;
// the query parameter only bypasses the browser's cached failed response.
const CDN_RETRY_DELAY_MS = 11_000;
const MAX_AUTO_RETRY_ATTEMPTS = 6;
const MAX_FAILED_LOAD_ATTEMPTS = MAX_AUTO_RETRY_ATTEMPTS + 1;
// The guarded proxy is retried only while busy, with backoff.
const MAX_PROXY_AUTO_RETRY_ATTEMPTS = 5;
const MAX_PROXY_RETRY_DELAY_MS = 12_000;
// Recovery attempts per failure kind. Loaded-but-undecodable bytes get one
// attempt; an upstream failure gets two, since the proxy holds it briefly.
const RECOVERY_RETRY_BUDGET = { available: 1, upstream: 2 } as const;
type RecoveryKind = keyof typeof RECOVERY_RETRY_BUDGET;
const NATURAL_IMAGE_RESERVED_ASPECT_RATIO = "16 / 9";
const NATURAL_IMAGE_MAX_HEIGHT = "16rem";

function withRetryCacheBust(src: string, retryTick: number): string {
  if (retryTick === 0) {
    return src;
  }

  try {
    const url = new URL(src);
    url.searchParams.set(IMAGE_RETRY_QUERY_PARAM, String(retryTick));
    return url.toString();
  } catch {
    const separator = src.includes("?") ? "&" : "?";
    return `${src}${separator}${IMAGE_RETRY_QUERY_PARAM}=${retryTick}`;
  }
}

function ImageProcessingRetryState() {
  const locale = useBrowserLocale();
  return (
    <div
      className="tw-flex tw-h-full tw-min-h-40 tw-w-full tw-items-center tw-justify-center tw-px-4 tw-py-8"
      aria-live="polite"
    >
      <span className="tw-text-sm tw-text-iron-400">
        {t(locale, "drop.media.processing")}
      </span>
    </div>
  );
}

function ImageLoadErrorState({ onRetry }: { readonly onRetry: () => void }) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-absolute tw-inset-0 tw-flex tw-h-full tw-min-h-40 tw-w-full tw-flex-col tw-items-center tw-justify-center tw-gap-2 tw-rounded-xl tw-bg-iron-900 tw-px-4 tw-py-8">
      <span className="tw-text-sm tw-text-iron-400">
        {t(locale, "drop.media.previewUnavailable")}
      </span>
      <Button
        type="button"
        onClick={onRetry}
        variant="tertiary"
        size="xs"
        className="tw-pointer-events-auto tw-relative tw-z-30"
      >
        {t(locale, "drop.media.retry")}
      </Button>
    </div>
  );
}

function NaturalHeightImage({
  imgRef,
  alt,
  src,
  imageScale,
  retryTick,
  onLoad,
  onFinalError,
  imageObjectPosition,
}: {
  readonly alt: string;
  readonly imgRef: React.RefObject<HTMLImageElement | null>;
  readonly src: string;
  readonly imageScale: ImageScale;
  readonly retryTick: number;
  readonly onLoad: () => void;
  readonly onFinalError: () => void;
  readonly imageObjectPosition: string;
}) {
  const [aspectRatio, setAspectRatio] = useState<string | undefined>();

  const handleLoad = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
      const { naturalHeight, naturalWidth } = event.currentTarget;

      if (naturalHeight > 0 && naturalWidth > 0) {
        setAspectRatio(`${naturalWidth} / ${naturalHeight}`);
      }

      onLoad();
    },
    [onLoad]
  );

  return (
    <span
      className={`tw-relative tw-block tw-min-h-40 tw-w-full tw-max-w-full tw-overflow-hidden tw-rounded-xl ${isGifImageUrl(src) ? "" : "tw-bg-iron-900/40"}`}
      style={{
        aspectRatio: aspectRatio ?? NATURAL_IMAGE_RESERVED_ASPECT_RATIO,
        maxHeight: NATURAL_IMAGE_MAX_HEIGHT,
      }}
    >
      {/* Drop media can come from hosts outside next.config.ts image remotePatterns. */}
      <DropImagePreview
        key={retryTick}
        ref={imgRef}
        originalSrc={src}
        fallback={null}
        imageScale={imageScale}
        alt={alt}
        fill
        sizes="(max-width: 768px) 100vw, 768px"
        className="tw-object-contain"
        style={{ objectPosition: imageObjectPosition }}
        onLoad={handleLoad}
        onError={onFinalError}
      />
    </span>
  );
}

function FillContainerImage({
  imgRef,
  alt,
  src,
  imageScale,
  retryTick,
  onLoad,
  onFinalError,
  imageObjectPosition,
}: {
  readonly alt: string;
  readonly imgRef: React.RefObject<HTMLImageElement | null>;
  readonly src: string;
  readonly imageScale: ImageScale;
  readonly retryTick: number;
  readonly onLoad: () => void;
  readonly onFinalError: () => void;
  readonly imageObjectPosition: string;
}) {
  return (
    <span className="tw-relative tw-block tw-h-full tw-w-full tw-overflow-hidden">
      {/* Drop media can come from hosts outside next.config.ts image remotePatterns. */}
      <DropImagePreview
        key={retryTick}
        ref={imgRef}
        originalSrc={src}
        fallback={null}
        imageScale={imageScale}
        alt={alt}
        fill
        sizes="(max-width: 768px) 100vw, 768px"
        className="tw-object-contain"
        style={{ objectPosition: imageObjectPosition }}
        onLoad={onLoad}
        onError={onFinalError}
      />
    </span>
  );
}

type WaveDropPartContentMediaImageProps = {
  readonly src: string;
  readonly imageScale?: ImageScale | undefined;
  readonly imageObjectPosition?: string | undefined;
  readonly galleryItemId?: string | undefined;
  readonly fillContainer?: boolean | undefined;
};

type ImageViewState = {
  readonly loaded: boolean;
  readonly isModalOpen: boolean;
  readonly failedAttempts: number;
  readonly retryPending: boolean;
  readonly retryTick: number;
  // An image element cannot read why the proxy failed; a probe is asking.
  readonly failureCheckPending: boolean;
  readonly recoveryRetries: Readonly<Record<RecoveryKind, number>>;
  readonly autoRetryStopped: boolean;
  readonly videoFailed: boolean;
};

type ImageViewAction =
  | { readonly type: "image-loaded" }
  | { readonly type: "image-error"; readonly checkFailure: boolean }
  | {
      readonly type: "failure-checked";
      readonly failure: DropMediaFailureKind;
    }
  | { readonly type: "video-failed" }
  | { readonly type: "manual-retry" }
  | { readonly type: "auto-retry" }
  | { readonly type: "open-modal" }
  | { readonly type: "close-modal" };

const initialImageViewState: ImageViewState = {
  loaded: false,
  isModalOpen: false,
  failedAttempts: 0,
  retryPending: false,
  retryTick: 0,
  failureCheckPending: false,
  recoveryRetries: { available: 0, upstream: 0 },
  autoRetryStopped: false,
  videoFailed: false,
};

function planRetry(
  state: ImageViewState,
  failure: DropMediaFailureKind
): Pick<ImageViewState, "recoveryRetries" | "retryPending"> {
  if (failure === "retryable" || failure === "definitive") {
    return {
      recoveryRetries: state.recoveryRetries,
      retryPending: failure === "retryable",
    };
  }
  const used = state.recoveryRetries[failure];
  if (used >= RECOVERY_RETRY_BUDGET[failure]) {
    return { recoveryRetries: state.recoveryRetries, retryPending: false };
  }
  return {
    recoveryRetries: { ...state.recoveryRetries, [failure]: used + 1 },
    retryPending: true,
  };
}

function imageViewReducer(
  state: ImageViewState,
  action: ImageViewAction
): ImageViewState {
  switch (action.type) {
    case "image-loaded":
      return {
        ...state,
        loaded: true,
        failedAttempts: 0,
        retryPending: false,
      };
    case "image-error": {
      const failedAttempts = state.failedAttempts + 1;
      if (!action.checkFailure) {
        return {
          ...state,
          loaded: false,
          failedAttempts,
          retryPending: failedAttempts <= MAX_AUTO_RETRY_ATTEMPTS,
        };
      }
      const mayRetry = failedAttempts <= MAX_PROXY_AUTO_RETRY_ATTEMPTS;
      return {
        ...state,
        loaded: false,
        failedAttempts,
        retryPending: false,
        failureCheckPending: mayRetry,
        autoRetryStopped: !mayRetry,
      };
    }
    case "failure-checked": {
      if (!state.failureCheckPending) {
        return state;
      }
      const plan = planRetry(state, action.failure);
      return {
        ...state,
        ...plan,
        failureCheckPending: false,
        autoRetryStopped: !plan.retryPending,
      };
    }
    case "video-failed":
      return { ...state, loaded: false, videoFailed: true };
    case "manual-retry":
      return {
        ...state,
        loaded: false,
        failedAttempts: 0,
        retryPending: false,
        failureCheckPending: false,
        recoveryRetries: initialImageViewState.recoveryRetries,
        autoRetryStopped: false,
        videoFailed: false,
        retryTick: state.retryTick + 1,
      };
    case "auto-retry":
      return {
        ...state,
        retryPending: false,
        retryTick: state.retryTick + 1,
      };
    case "open-modal":
      return { ...state, isModalOpen: true };
    case "close-modal":
      return { ...state, isModalOpen: false };
    default:
      return assertNever(action);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled image view action: ${JSON.stringify(value)}`);
}

export default function WaveDropPartContentMediaImage({
  src,
  imageScale = ImageScale.AUTOx450,
  ...props
}: WaveDropPartContentMediaImageProps) {
  return (
    <WaveDropPartContentMediaImageContent
      key={`${src}:${imageScale}`}
      src={src}
      imageScale={imageScale}
      {...props}
    />
  );
}

function WaveDropPartContentMediaImageContent({
  src,
  imageScale,
  imageObjectPosition = "center",
  galleryItemId,
  fillContainer = false,
}: WaveDropPartContentMediaImageProps & { readonly imageScale: ImageScale }) {
  const locale = useBrowserLocale();
  const [imageViewState, dispatchImageView] = useReducer(
    imageViewReducer,
    initialImageViewState
  );
  const { isCapacitor } = useCapacitor();
  const imageGallery = useDropImageGallery();
  const imageFrameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const modalImageRef = useRef<HTMLImageElement>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const giphyVideo = imageViewState.videoFailed
    ? null
    : getGiphyVideoPreviewSources(src);
  const usesGiphyVideo = giphyVideo !== null;
  const previewSrc = withRetryCacheBust(src, imageViewState.retryTick);
  const previewSources = getDropImagePreviewSources(previewSrc, imageScale);
  const lastPreviewSource = previewSources.at(-1);
  // Only the same-origin proxy can be asked why a load failed.
  const proxyPreviewSrc =
    lastPreviewSource && isGuardedImageProxyUrl(lastPreviewSource)
      ? lastPreviewSource
      : null;
  const checksProxyFailures = proxyPreviewSrc !== null;
  const { downloadMedia, shareMedia, isDownloading, openLabel, openMedia } =
    useMediaActions({
      url: src,
      fallbackFileName: "image",
      dialogTitle: t(locale, "drop.media.saveDialogTitle"),
      mimeType: "image",
    });

  const handleImageLoad = useCallback(() => {
    dispatchImageView({ type: "image-loaded" });
  }, []);

  const handleError = useCallback(() => {
    dispatchImageView({
      type: "image-error",
      checkFailure: checksProxyFailures,
    });
  }, [checksProxyFailures]);

  const handleVideoLoad = useCallback(() => {
    setVideoPlaying(videoRef.current ? !videoRef.current.paused : false);
    dispatchImageView({ type: "image-loaded" });
  }, []);

  // A failed MP4 rendition falls back to the existing GIF preview.
  const handleVideoError = useCallback(() => {
    dispatchImageView({ type: "video-failed" });
  }, []);

  const manualRetry = useCallback(() => {
    dispatchImageView({ type: "manual-retry" });
  }, []);

  const retryDelayMs = checksProxyFailures
    ? Math.min(
        AUTO_RETRY_DELAY_MS *
          2 ** Math.max(0, imageViewState.failedAttempts - 1),
        MAX_PROXY_RETRY_DELAY_MS
      )
    : CDN_RETRY_DELAY_MS;

  useEffect(() => {
    if (!imageViewState.retryPending) {
      return;
    }

    const retryTimeout = window.setTimeout(() => {
      dispatchImageView({ type: "auto-retry" });
    }, retryDelayMs);

    return () => window.clearTimeout(retryTimeout);
  }, [imageViewState.retryPending, retryDelayMs]);

  useEffect(() => {
    if (!imageViewState.failureCheckPending || !proxyPreviewSrc) {
      return;
    }

    const controller = new AbortController();
    probeDropMediaFailure(proxyPreviewSrc, controller.signal)
      .then((failure) =>
        dispatchImageView({ type: "failure-checked", failure })
      )
      .catch(() => undefined);

    return () => controller.abort();
  }, [imageViewState.failureCheckPending, proxyPreviewSrc]);

  const handleOpenModal = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (galleryItemId && imageGallery?.openImage(galleryItemId)) {
        return;
      }

      dispatchImageView({ type: "open-modal" });
    },
    [galleryItemId, imageGallery]
  );

  const handleCloseModal = useCallback(() => {
    dispatchImageView({ type: "close-modal" });
  }, []);

  const handleFullScreen = useCallback(() => {
    const fullscreenTarget =
      modalImageRef.current ??
      (usesGiphyVideo ? videoRef.current : imgRef.current);
    if (fullscreenTarget) {
      requestCenteredImageFullscreen(fullscreenTarget);
    }
  }, [usesGiphyVideo]);
  const imageActionBoundsStyle = useContainedImageBoundsStyle({
    containerRef: imageFrameRef,
    imageRef: usesGiphyVideo ? videoRef : imgRef,
    loaded: imageViewState.loaded,
    objectPosition: imageObjectPosition,
  });

  const hasPreview = getDropImagePreviewSources(src, imageScale).length > 0;
  const showError =
    !hasPreview ||
    imageViewState.autoRetryStopped ||
    imageViewState.failedAttempts >= MAX_FAILED_LOAD_ATTEMPTS;
  const showProcessing =
    !showError &&
    (imageViewState.retryPending || imageViewState.failureCheckPending);
  const showGifLoading =
    isGifImageUrl(src) &&
    !imageViewState.loaded &&
    !showError &&
    !showProcessing;
  const image = fillContainer ? (
    <FillContainerImage
      key={imageViewState.retryTick}
      alt={t(locale, "drop.media.alt")}
      imgRef={imgRef}
      src={previewSrc}
      imageScale={imageScale}
      retryTick={imageViewState.retryTick}
      onLoad={handleImageLoad}
      onFinalError={handleError}
      imageObjectPosition={imageObjectPosition}
    />
  ) : (
    <NaturalHeightImage
      key={imageViewState.retryTick}
      alt={t(locale, "drop.media.alt")}
      imgRef={imgRef}
      src={previewSrc}
      imageScale={imageScale}
      retryTick={imageViewState.retryTick}
      onLoad={handleImageLoad}
      onFinalError={handleError}
      imageObjectPosition={imageObjectPosition}
    />
  );

  const media = giphyVideo ? (
    <GiphyVideoPreview
      key={imageViewState.retryTick}
      videoRef={videoRef}
      videoSrc={giphyVideo.videoSrc}
      posterSrc={giphyVideo.posterSrc}
      alt={t(locale, "drop.media.gifAnimationAlt")}
      fillContainer={fillContainer}
      objectPosition={imageObjectPosition}
      onLoad={handleVideoLoad}
      onError={handleVideoError}
      onPlayingChange={setVideoPlaying}
    />
  ) : (
    image
  );

  return (
    <>
      <div
        ref={imageFrameRef}
        className={`tw-relative tw-w-full tw-min-w-0 ${
          fillContainer ? "tw-h-full" : ""
        }`}
      >
        {media}
        {showGifLoading && <GifPreviewLoadingIndicator />}
        {showError && <ImageLoadErrorState onRetry={manualRetry} />}
        {showProcessing && (
          <div className="tw-absolute tw-inset-0 tw-rounded-xl tw-bg-iron-900">
            <ImageProcessingRetryState />
          </div>
        )}
        <div
          className="tw-group/media tw-pointer-events-none tw-absolute tw-z-20"
          style={imageActionBoundsStyle ?? { inset: 0 }}
        >
          <button
            type="button"
            onClick={handleOpenModal}
            aria-label={t(locale, "drop.media.openMedia")}
            className="tw-pointer-events-auto tw-absolute tw-inset-0 tw-z-10 tw-cursor-zoom-in tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-shadow-[0_0_0_4px_rgba(0,0,0,0.72)] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-white"
          />
          {usesGiphyVideo && !showError && (
            <GiphyPlaybackToggle
              videoRef={videoRef}
              playing={videoPlaying}
              autoHide={videoPlaying || !imageViewState.loaded}
            />
          )}
          {imageViewState.loaded || showError ? (
            <InlineMediaActions
              variant="image"
              onOpen={openMedia}
              openLabel={openLabel}
              onDownload={downloadMedia}
              onShare={shareMedia}
              isDownloading={isDownloading}
              onFullscreen={handleFullScreen}
              fullscreenTargetAvailable={!isCapacitor && imageViewState.loaded}
              visibility={showError ? "always" : "desktop-hover"}
            />
          ) : null}
        </div>
      </div>

      <div className="tw-sr-only" role="status">
        {showError
          ? t(locale, "drop.media.previewUnavailable")
          : !imageViewState.loaded &&
            !showGifLoading &&
            t(locale, "drop.media.loading")}
      </div>

      {imageViewState.isModalOpen && (
        <ImageMediaModal
          src={src}
          imageRef={modalImageRef}
          onClose={handleCloseModal}
          onOpen={openMedia}
          openLabel={openLabel}
          onDownload={downloadMedia}
          onShare={shareMedia}
          isDownloading={isDownloading}
          onFullscreen={handleFullScreen}
          fullscreenTargetAvailable={!isCapacitor}
        />
      )}
    </>
  );
}
