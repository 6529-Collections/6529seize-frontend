"use client";

import { rememberMediaAspectRatio } from "./mediaAspectRatioCache";
import { usePrefersReducedMotion } from "./SeizeVideoPlayer.config";
import { useLocalImagePreviewSource } from "./LocalImagePreviewContext";
import { getGiphyVideoRendition } from "@/app/api/og-metadata/_lib/giphyRenditions";
import { isAllowedOgImageSourceUrl } from "@/app/api/og-metadata/_lib/imageProxyPolicy";
import { resolveIpfsUrlSync } from "@/components/ipfs/IPFSContext";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { isFirstPartyMediaOrigin } from "@/lib/media/first-party-media";
import {
  getAnimatedImagePreviewUri,
  isGifImageUrl,
  getLegacyGifPreviewUri,
  isUploadedDropGif,
} from "@/helpers/gif-preview.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import Image, { type ImageProps } from "next/image";
import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

const IMAGE_PROXY_PATH = "/api/og-metadata/image";
/** Bypasses the browser cache; the first-party CDN ignores query parameters. */
export const IMAGE_RETRY_QUERY_PARAM = "drop_media_retry";

export const isGuardedImageProxyUrl = (src: string): boolean =>
  src.startsWith(`${IMAGE_PROXY_PATH}?`);

// The retry marker belongs on the proxy URL: on the source URL it would reach
// the upstream host and split the proxy's cache for one image.
function getGuardedImageProxyUrl(
  source: string,
  params: Readonly<Record<string, string>>
): string {
  let url = source;
  let retry: string | null = null;
  try {
    const parsed = new URL(source);
    retry = parsed.searchParams.get(IMAGE_RETRY_QUERY_PARAM);
    if (retry !== null) {
      parsed.searchParams.delete(IMAGE_RETRY_QUERY_PARAM);
      url = parsed.toString();
    }
  } catch {
    // Callers only pass URLs the proxy policy accepted.
  }
  const query = new URLSearchParams({ url, ...params });
  if (retry !== null) {
    query.set(IMAGE_RETRY_QUERY_PARAM, retry);
  }
  return `${IMAGE_PROXY_PATH}?${query.toString()}`;
}

/**
 * Giphy GIFs play from Giphy's MP4 rendition through the same-origin proxy,
 * which passes the bytes through without re-encoding. The still is the poster
 * for viewers who prefer reduced motion.
 */
export function getGiphyVideoPreviewSources(
  src: string
): { readonly videoSrc: string; readonly posterSrc: string } | null {
  const rendition = getGiphyVideoRendition(src);
  return rendition
    ? {
        videoSrc: getGuardedImageProxyUrl(rendition.videoUrl, {
          format: "mp4",
        }),
        posterSrc: getGuardedImageProxyUrl(rendition.stillUrl, { w: "800" }),
      }
    : null;
}

export function getDropImagePreviewSources(
  src: string,
  scale: ImageScale,
  {
    preferAnimation = false,
    allowOriginalGif = true,
  }: { preferAnimation?: boolean; allowOriginalGif?: boolean } = {}
) {
  const original = resolveIpfsUrlSync(src);
  // An IPFS gateway URL is still an original, even when resolving it changes
  // the URL string. Try bounded CDN copies before the guarded external proxy.
  const previews = [scale, ImageScale.AUTOx450].map((size) =>
    isGifImageUrl(original)
      ? getAnimatedImagePreviewUri(original, size)
      : getScaledImageUri(original, size)
  );
  // Keep the original as a fallback only for uploads whose preview can be
  // attempted on the first-party resize route.
  const fallbackToOriginal =
    allowOriginalGif && isUploadedDropGif(original) && previews[0] !== original;
  const resizedPreviews = previews.filter((url) => url !== original);
  const ordered =
    preferAnimation || fallbackToOriginal
      ? [
          ...resizedPreviews,
          ...(fallbackToOriginal ? [original] : []),
          ...resizedPreviews.map(getLegacyGifPreviewUri),
        ]
      : resizedPreviews.flatMap((url) => [url, getLegacyGifPreviewUri(url)]);
  const sources = [...new Set(ordered)];
  if (sources.length || !isAllowedOgImageSourceUrl(original)) return sources;

  // External embeds have no CDN scale path. The existing guarded image proxy
  // returns a bounded image, never source bytes; oversized animations use a still.
  return [
    getGuardedImageProxyUrl(original, {
      animated: "1",
      w: scale === ImageScale.AUTOx1080 ? "1200" : "800",
    }),
  ];
}

// Submission artwork uses the existing Next optimizer on the uploaded source,
// rather than optimizing a previously downscaled CDN copy. Keep this opt-in
// limited to first-party raster uploads covered by next.config remotePatterns.
function getHighQualityArtworkImageSrc(src: string): string | null {
  const original = resolveIpfsUrlSync(src);
  try {
    const url = new URL(original);
    if (
      isFirstPartyMediaOrigin(url.origin) &&
      url.pathname.startsWith("/drops/") &&
      /\.(jpe?g|png|webp|avif)$/i.test(url.pathname)
    )
      return original;
  } catch {
    return null;
  }
  return null;
}

type Props = Omit<ImageProps, "src" | "unoptimized" | "onError"> & {
  readonly fallback?: ReactNode;
  readonly originalSrc: string;
  readonly imageScale: ImageScale;
  readonly onError?: (() => void) | undefined;
  readonly preferHighQuality?: boolean | undefined;
  /** Disable the direct fallback when the HD control manages the original. */
  readonly allowOriginalGif?: boolean | undefined;
  readonly preferGifPoster?: boolean | undefined;
  // Reports unavailable guaranteed-animated previews once per mount. A legacy
  // or external preview can still animate, but does not guarantee animation.
  readonly onAnimatedPreviewUnavailable?: (() => void) | undefined;
};

const PreviewAttempt = forwardRef<
  HTMLImageElement,
  Omit<Props, "preferGifPoster"> & {
    readonly gifRendition?: "poster" | "animation";
  }
>(
  (
    {
      originalSrc,
      imageScale,
      onError,
      alt,
      fallback,
      preferHighQuality = false,
      allowOriginalGif = true,
      gifRendition,
      onAnimatedPreviewUnavailable,
      onLoad,
      ...props
    },
    ref
  ) => {
    const locale = useBrowserLocale();
    const [attempt, setAttempt] = useState(0);
    const failedAttempt = useRef<number | null>(null);
    const notifiedAnimationFallback = useRef(false);
    const localSource = useLocalImagePreviewSource(originalSrc);
    const highQualitySrc = preferHighQuality
      ? getHighQualityArtworkImageSrc(originalSrc)
      : null;
    const previewSources = localSource
      ? [localSource]
      : getDropImagePreviewSources(originalSrc, imageScale, {
          preferAnimation: Boolean(onAnimatedPreviewUnavailable),
          allowOriginalGif: allowOriginalGif && !onAnimatedPreviewUnavailable,
        });
    let sources = highQualitySrc
      ? [highQualitySrc, ...previewSources]
      : previewSources;
    if (gifRendition) {
      const animatedPreviews = previewSources.filter(
        (url) => getLegacyGifPreviewUri(url) !== url
      );
      // Legacy CDN sizes can still animate. Use the first frame of the
      // resized copy so the browser receives a still and skips the upload.
      const width = imageScale === ImageScale.AUTOx1080 ? "1080" : "600";
      sources =
        gifRendition === "poster"
          ? animatedPreviews.map((url) =>
              getGuardedImageProxyUrl(getLegacyGifPreviewUri(url), { w: width })
            )
          : animatedPreviews;
    }
    const source = sources[attempt];
    const optimizationProps = source === highQualitySrc ? { quality: 100 } : {};
    const notifyAnimatedPreviewUnavailable = useCallback(() => {
      if (!isGifImageUrl(originalSrc) || notifiedAnimationFallback.current)
        return;
      notifiedAnimationFallback.current = true;
      onAnimatedPreviewUnavailable?.();
    }, [originalSrc, onAnimatedPreviewUnavailable]);

    useEffect(() => {
      // This callback uses an internal notification guard, not the forwarded DOM ref.
      // eslint-disable-next-line react-you-might-not-need-an-effect/no-pass-ref-to-parent
      if (sources.length === 0) notifyAnimatedPreviewUnavailable();
    }, [sources.length, notifyAnimatedPreviewUnavailable]);

    return (
      <>
        {fallback === undefined && (
          <span
            role="status"
            className={
              source
                ? "tw-sr-only"
                : "tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-rounded-xl tw-bg-iron-900 tw-p-4 tw-text-center tw-text-sm tw-text-iron-400"
            }
          >
            {!source && t(locale, "drop.media.previewUnavailable")}
          </span>
        )}
        {source ? (
          <Image
            {...props}
            alt={alt}
            ref={ref}
            src={source}
            unoptimized={source !== highQualitySrc}
            {...optimizationProps}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              rememberMediaAspectRatio(
                originalSrc,
                naturalWidth,
                naturalHeight
              );
              onLoad?.(event);
              // Legacy and external previews can be stills. Only the versioned
              // GIF contract guarantees animation without inspecting the bytes.
              if (getLegacyGifPreviewUri(source) === source)
                notifyAnimatedPreviewUnavailable();
            }}
            onError={() => {
              // Repeated errors from one source must not skip its fallback or
              // notify the parent twice before React commits the next render.
              if (failedAttempt.current === attempt) return;
              failedAttempt.current = attempt;
              setAttempt(attempt + 1);
              const nextSource = sources[attempt + 1];
              if (
                !nextSource ||
                getLegacyGifPreviewUri(nextSource) === nextSource
              )
                notifyAnimatedPreviewUnavailable();
              if (attempt + 1 === sources.length) onError?.();
            }}
          />
        ) : (
          fallback
        )}
      </>
    );
  }
);
PreviewAttempt.displayName = "PreviewAttempt";

const GifPosterPreview = forwardRef<
  HTMLImageElement,
  Omit<Props, "preferGifPoster" | "allowOriginalGif">
>((props, ref) => {
  const [posterStatus, setPosterStatus] = useState<
    "loading" | "ready" | "failed"
  >("loading");
  const [animationReady, setAnimationReady] = useState(false);
  const { onError } = props;
  const handleMotionChange = useCallback(
    (reducedMotion: boolean) => {
      if (reducedMotion && posterStatus === "failed") onError?.();
    },
    [onError, posterStatus]
  );
  const prefersReducedMotion = usePrefersReducedMotion(handleMotionChange);
  if (prefersReducedMotion && animationReady) setAnimationReady(false);
  const showAnimation = animationReady && !prefersReducedMotion;

  return (
    <>
      {posterStatus !== "failed" && (
        <PreviewAttempt
          {...props}
          ref={showAnimation ? null : ref}
          alt={showAnimation ? "" : props.alt}
          style={{
            ...props.style,
            visibility: showAnimation ? "hidden" : undefined,
          }}
          fallback={null}
          allowOriginalGif={false}
          gifRendition="poster"
          onAnimatedPreviewUnavailable={undefined}
          onLoad={(event) => {
            setPosterStatus("ready");
            props.onLoad?.(event);
          }}
          onError={() => {
            setPosterStatus("failed");
            if (prefersReducedMotion) onError?.();
          }}
        />
      )}
      {posterStatus !== "loading" && !prefersReducedMotion && (
        <PreviewAttempt
          {...props}
          ref={showAnimation ? ref : null}
          alt={showAnimation ? props.alt : ""}
          style={{
            ...props.style,
            visibility: showAnimation ? undefined : "hidden",
          }}
          fallback={null}
          allowOriginalGif={false}
          gifRendition="animation"
          onLoad={(event) => {
            setAnimationReady(true);
            if (posterStatus === "failed") props.onLoad?.(event);
          }}
          onError={() => {
            if (posterStatus === "failed") props.onError?.();
          }}
        />
      )}
    </>
  );
});
GifPosterPreview.displayName = "GifPosterPreview";

// A new gallery item or retry starts with its own preview, never the old source.
export const DropImagePreview = forwardRef<HTMLImageElement, Props>(
  ({ preferGifPoster, ...props }, ref) => {
    const key = `${props.originalSrc}:${props.imageScale}:${props.preferHighQuality ?? false}:${props.allowOriginalGif ?? true}:${Boolean(props.onAnimatedPreviewUnavailable)}`;

    return preferGifPoster && isUploadedDropGif(props.originalSrc) ? (
      <GifPosterPreview key={key} {...props} ref={ref} />
    ) : (
      <PreviewAttempt key={key} {...props} ref={ref} />
    );
  }
);
DropImagePreview.displayName = "DropImagePreview";
