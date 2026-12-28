"use client";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/art-browse";

import React, { useCallback, useEffect, useRef, useState } from "react";
import styles from "./LFGSlideshow.module.css";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faExpand,
  faPause,
  faPlay,
  faXmarkCircle,
} from "@fortawesome/free-solid-svg-icons";
import { commonApiFetch } from "@/services/api/common-api";
import type { ApiNftMedia } from "@/generated/models/ApiNftMedia";
import { enterArtFullScreen, fullScreenSupported } from "@/helpers/Helpers";
import { createPortal } from "react-dom";
import NextImage from "next/image";
import { FocusTrap } from "focus-trap-react";
import "@/i18n/namespaces/nextgen-gallery";
import SeizeVideoPlayer from "@/components/drops/view/item/content/media/SeizeVideoPlayer";

const DEFAULT_TIMEOUT = 10000;
const SLIDESHOW_ID = "lfg-slideshow";

const getMediaField = (value: unknown) =>
  typeof value === "string" ? value : "";

const isVideo = (url: string | null | undefined) =>
  getMediaField(url).toLowerCase().endsWith(".mp4");

const preloadMedia = (mediaItem: ApiNftMedia) => {
  const animation = getMediaField(mediaItem.animation);
  const image = getMediaField(mediaItem.image);

  if (isVideo(animation)) {
    const video = document.createElement("video");
    video.src = animation;
    video.load();
  } else if (image.length > 0) {
    const img = new Image();
    img.src = image;
  }
};

const preloadNext = (mediaItems: ApiNftMedia[], index: number) => {
  const nextIndex = (index + 1) % mediaItems.length;
  const nextMedia = mediaItems[nextIndex];

  if (!nextMedia) {
    return;
  }

  preloadMedia(nextMedia);
};

const LFGSlideshow: React.FC<{
  isOpen: boolean;
  contract: string;
  setIsOpen: (isOpen: boolean) => void;
}> = ({ isOpen, contract, setIsOpen }) => {
  const locale = useBrowserLocale();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const slideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [media, setMedia] = useState<ApiNftMedia[]>([]);
  const [loaded, setLoaded] = useState(false);

  const clearSlideTimer = useCallback(() => {
    if (slideTimer.current !== null) {
      clearTimeout(slideTimer.current);
      slideTimer.current = null;
    }
  }, []);

  const nextSlide = useCallback(() => {
    clearSlideTimer();
    setCurrentIndex((prevIndex) =>
      media.length > 0 ? (prevIndex + 1) % media.length : prevIndex
    );
  }, [clearSlideTimer, media.length]);

  const closeSlideshow = useCallback(() => {
    clearSlideTimer();
    setPaused(false);
    setIsOpen(false);
  }, [clearSlideTimer, setIsOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeSlideshow();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeSlideshow, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    let canceled = false;

    void commonApiFetch<ApiNftMedia[]>({
      endpoint: `nfts/${contract}/media`,
    })
      .then((loadedMedia) => {
        if (canceled) {
          return;
        }

        setMedia(loadedMedia);
        setCurrentIndex(0);
        const firstMedia = loadedMedia[0];
        if (firstMedia) {
          preloadMedia(firstMedia);
        }
      })
      .catch(() => {
        if (!canceled) {
          setMedia([]);
          setCurrentIndex(0);
        }
      })
      .finally(() => {
        if (!canceled) setLoaded(true);
      });

    return () => {
      canceled = true;
    };
  }, [contract]);

  useEffect(() => {
    if (!isOpen || media.length === 0) return;

    const currentMedia = media[currentIndex];
    if (!currentMedia) return;

    preloadNext(media, currentIndex);

    if (isVideo(currentMedia.animation)) {
      const videoElement = videoRef.current;
      if (videoElement !== null) {
        const handleEnded = () => {
          nextSlide();
        };

        const handleVolumeChange = () => {
          setIsMuted(videoElement.muted);
        };

        videoElement.addEventListener("ended", handleEnded);
        videoElement.addEventListener("volumechange", handleVolumeChange);
        return () => {
          videoElement.removeEventListener("ended", handleEnded);
          videoElement.removeEventListener("volumechange", handleVolumeChange);
        };
      }
    } else if (!paused) {
      slideTimer.current = setTimeout(nextSlide, DEFAULT_TIMEOUT);
    }

    return () => {
      clearSlideTimer();
    };
  }, [clearSlideTimer, currentIndex, isOpen, media, nextSlide, paused]);

  const currentMedia = media[currentIndex];

  if (!isOpen) {
    return <></>;
  }

  const currentAnimation = getMediaField(currentMedia?.animation);
  const currentImage = getMediaField(currentMedia?.image);

  const slideshow = (
    <FocusTrap
      focusTrapOptions={{
        fallbackFocus: `#${SLIDESHOW_ID}`,
        initialFocus: () => closeRef.current ?? false,
        escapeDeactivates: false,
      }}
    >
      <div
        id={SLIDESHOW_ID}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t(locale, "artBrowse.startTheShow")}
        className={styles["slideshowContainer"]}
      >
        <div className={styles["slideButtons"]}>
          {currentMedia && !isVideo(currentAnimation) && (
            <button
              type="button"
              className={styles["slideButton"]}
              aria-label={
                paused
                  ? t(locale, "nextgenGallery.slideshow.playAction")
                  : t(locale, "nextgenGallery.slideshow.pauseAction")
              }
              onClick={() => setPaused((value) => !value)}
            >
              <FontAwesomeIcon
                aria-hidden="true"
                icon={paused ? faPlay : faPause}
              />
            </button>
          )}
          {currentMedia && fullScreenSupported() && (
            <button
              type="button"
              className={styles["slideButton"]}
              aria-label={t(locale, "media.interactive.fullscreen")}
              onClick={() => void enterArtFullScreen(SLIDESHOW_ID)}
            >
              <FontAwesomeIcon aria-hidden="true" icon={faExpand} />
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            className={styles["slideButton"]}
            aria-label={t(locale, "common.close")}
            onClick={closeSlideshow}
          >
            <FontAwesomeIcon aria-hidden="true" icon={faXmarkCircle} />
          </button>
        </div>
        <div className={styles["slide"]}>
          {!currentMedia && (
            <span role="status" className="tw-text-white">
              {loaded
                ? t(locale, "common.unavailable")
                : t(locale, "common.loading")}
            </span>
          )}
          {currentMedia &&
            (isVideo(currentAnimation) ? (
              <SeizeVideoPlayer
                videoRef={videoRef}
                template="slideshow"
                autoPlay
                muted={isMuted}
                src={currentAnimation}
                poster={currentImage.length > 0 ? currentImage : undefined}
                loop={false}
                layout="fill"
              />
            ) : (
              <NextImage
                unoptimized
                fill
                loading="eager"
                src={currentImage}
                alt={t(locale, "artBrowse.lfgSlideAlt", {
                  number: formatInteger(locale, currentIndex + 1),
                })}
              />
            ))}
        </div>
      </div>
    </FocusTrap>
  );

  if (typeof document === "undefined") {
    return <></>;
  }

  return createPortal(slideshow, document.body);
};

export const LFGButton: React.FC<{
  contract: string;
  className?: string | undefined;
}> = ({ contract, className = "" }) => {
  const locale = useBrowserLocale();

  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <LFGSlideshow contract={contract} isOpen={isOpen} setIsOpen={setIsOpen} />
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`${className} desktop-hover:hover:tw-text-primary-200 active:tw-text-primary-100 tw-inline-flex tw-h-10 tw-items-center tw-justify-center tw-whitespace-nowrap tw-rounded-lg tw-border tw-border-solid tw-border-primary-500/60 tw-bg-primary-500/10 tw-px-3.5 tw-text-xs tw-font-semibold tw-text-primary-300 tw-shadow-sm tw-shadow-black/20 tw-transition-colors tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 active:tw-border-primary-400 active:tw-bg-primary-500/20 enabled:tw-cursor-pointer desktop-hover:hover:tw-border-primary-400 desktop-hover:hover:tw-bg-primary-500/15`}
      >
        {t(locale, "artBrowse.startTheShow")}
      </button>
    </>
  );
};
