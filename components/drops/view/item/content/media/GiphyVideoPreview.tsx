"use client";

import { usePrefersReducedMotion } from "./SeizeVideoPlayer.config";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  PauseIcon as PauseOutlineIcon,
  PlayIcon as PlayOutlineIcon,
} from "@heroicons/react/24/outline";
import { PauseIcon, PlayIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";
import {
  useCallback,
  useEffect,
  useState,
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";

const RESERVED_ASPECT_RATIO = "16 / 9";
const NATURAL_MAX_HEIGHT = "16rem";

// While playing (or before the first frame), the control stays out of the way
// on hover-capable devices until the media is hovered or keyboard focus enters
// it; touch devices (and hybrids that report no fine hover) always show it.
const AUTO_HIDE_CLASS =
  "desktop-hover:tw-pointer-events-none desktop-hover:tw-opacity-0 desktop-hover:tw-transition-opacity desktop-hover:tw-duration-200 desktop-hover:group-hover/media:tw-pointer-events-auto desktop-hover:group-hover/media:tw-opacity-100 group-focus-within/media:tw-pointer-events-auto group-focus-within/media:tw-opacity-100 touch-only:tw-pointer-events-auto touch-only:tw-opacity-100 motion-reduce:tw-transition-none";

const TOGGLE_BASE_CLASS =
  "tw-pointer-events-auto tw-inline-flex tw-size-9 tw-items-center tw-justify-center tw-border-0 tw-p-0 tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 desktop-hover:hover:tw-bg-iron-700";

// Inline, the control floats in the media's corner. In the expanded popup it is
// the first toolbar button, styled like its neighbours, so its Tab position
// matches where it sits and it cannot crowd the gallery controls.
const TOGGLE_PLACEMENT = {
  inline: {
    className:
      "tw-absolute tw-bottom-[5px] tw-left-[5px] tw-z-30 tw-rounded-lg tw-bg-iron-950/90 tw-shadow-lg tw-shadow-black/20 tw-ring-1 tw-ring-inset tw-ring-iron-700/60 tw-backdrop-blur focus-visible:tw-outline-offset-2 focus-visible:tw-outline-white",
    iconClassName: "tw-size-4",
    PlayGlyph: PlayIcon,
    PauseGlyph: PauseIcon,
  },
  toolbar: {
    className:
      "tw-bg-transparent tw-transition tw-duration-200 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-400",
    iconClassName: "tw-size-5",
    PlayGlyph: PlayOutlineIcon,
    PauseGlyph: PauseOutlineIcon,
  },
} as const;

type GiphyVideoPreviewProps = {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly videoSrc: string;
  readonly posterSrc: string;
  readonly alt: string;
  readonly fillContainer: boolean;
  readonly objectPosition: string;
  readonly onLoad: () => void;
  readonly onError: () => void;
  readonly onPlayingChange: (playing: boolean) => void;
};

/**
 * Plays a Giphy GIF from its MP4 rendition: muted, looping and inline, like
 * the GIF, at a fraction of the bytes. Viewers who prefer reduced motion get
 * the still frame and start playback themselves.
 */
export function GiphyVideoPreview({
  videoRef,
  videoSrc,
  posterSrc,
  alt,
  fillContainer,
  objectPosition,
  onLoad,
  onError,
  onPlayingChange,
}: GiphyVideoPreviewProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [aspectRatio, setAspectRatio] = useState<string | undefined>();

  // A changed motion preference remounts the element, and the element it
  // drops sends no pause event; the fresh one starts paused.
  useEffect(() => {
    onPlayingChange(false);
  }, [prefersReducedMotion, onPlayingChange]);

  const handleLoadedMetadata = useCallback(
    (event: SyntheticEvent<HTMLVideoElement>) => {
      const { videoHeight, videoWidth } = event.currentTarget;
      if (videoHeight > 0 && videoWidth > 0) {
        setAspectRatio(`${videoWidth} / ${videoHeight}`);
      }
      onLoad();
    },
    [onLoad]
  );

  return (
    <span
      className={
        fillContainer
          ? "tw-relative tw-block tw-h-full tw-w-full tw-overflow-hidden"
          : "tw-relative tw-block tw-min-h-40 tw-w-full tw-max-w-full tw-overflow-hidden tw-rounded-xl"
      }
      style={
        fillContainer
          ? undefined
          : {
              aspectRatio: aspectRatio ?? RESERVED_ASPECT_RATIO,
              maxHeight: NATURAL_MAX_HEIGHT,
            }
      }
    >
      <video
        // A changed motion preference (including the first client render
        // after hydration) remounts the element instead of leaving it playing.
        key={prefersReducedMotion ? "still" : "autoplay"}
        ref={videoRef}
        src={videoSrc}
        aria-label={alt}
        autoPlay={!prefersReducedMotion}
        muted
        loop
        playsInline
        disablePictureInPicture
        preload={prefersReducedMotion ? "metadata" : "auto"}
        poster={prefersReducedMotion ? posterSrc : undefined}
        className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain"
        style={{ objectPosition }}
        onLoadedMetadata={handleLoadedMetadata}
        onError={onError}
        onPlay={() => onPlayingChange(true)}
        onPause={() => onPlayingChange(false)}
      />
    </span>
  );
}

/**
 * Pauses and resumes the animation (WCAG 2.2.2). It is mounted with the video,
 * so no motion can play without it.
 */
export function GiphyPlaybackToggle({
  videoRef,
  playing,
  autoHide,
  onPlaybackRequest,
  placement = "inline",
}: {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly playing: boolean;
  readonly autoHide: boolean;
  readonly onPlaybackRequest?: (action: "play" | "pause") => void;
  readonly placement?: keyof typeof TOGGLE_PLACEMENT | undefined;
}) {
  const locale = useBrowserLocale();
  const { className, iconClassName, PlayGlyph, PauseGlyph } =
    TOGGLE_PLACEMENT[placement];
  const Glyph = playing ? PauseGlyph : PlayGlyph;
  const label = t(
    locale,
    playing ? "drop.media.pauseAnimation" : "drop.media.playAnimation"
  );
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (video.paused) {
      onPlaybackRequest?.("play");
      video.play().catch(() => undefined);
    } else {
      onPlaybackRequest?.("pause");
      video.pause();
    }
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={handleClick}
      className={clsx(
        TOGGLE_BASE_CLASS,
        className,
        autoHide && AUTO_HIDE_CLASS
      )}
    >
      <Glyph className={iconClassName} aria-hidden="true" />
    </button>
  );
}
