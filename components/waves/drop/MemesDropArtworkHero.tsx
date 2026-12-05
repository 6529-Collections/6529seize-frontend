"use client";

import artworkStyles from "@/components/drops/view/item/content/media/ArtworkFrame.module.css";
import DropListItemContentMedia from "@/components/drops/view/item/content/media/DropListItemContentMedia";
import videoFrameStyles from "@/components/drops/view/item/content/media/SeizeVideoFrame.module.css";
import { isUploadedDropGif } from "@/helpers/gif-preview.helpers";
import { ImageScale } from "@/helpers/image.helpers";
import clsx from "clsx";
import {
  useRef,
  useState,
  type CSSProperties,
  type SyntheticEvent,
} from "react";
import {
  getCachedMediaAspectRatio,
  rememberMediaAspectRatio,
} from "@/components/drops/view/item/content/media/mediaAspectRatioCache";
import type { MemesDropMedia } from "./memesDropPanelTypes";
import { useAutomaticSubmissionGifOriginal } from "./useAutomaticSubmissionGifOriginal";

interface MemesDropArtworkHeroProps {
  readonly artworkMedia?: MemesDropMedia | null | undefined;
}

export function MemesDropArtworkHero({
  artworkMedia,
}: MemesDropArtworkHeroProps) {
  return (
    <MemesDropArtwork
      key={
        artworkMedia
          ? `${artworkMedia.mime_type}:${artworkMedia.url}`
          : undefined
      }
      artworkMedia={artworkMedia}
    />
  );
}

function MemesDropArtwork({ artworkMedia }: MemesDropArtworkHeroProps) {
  const allowAutomaticOriginal = useAutomaticSubmissionGifOriginal();
  const loadStrategy =
    artworkMedia?.mime_type === "text/html" ? "in-view" : "eager";
  const isImage = artworkMedia?.mime_type.startsWith("image/") ?? false;
  const isVideo = artworkMedia?.mime_type.includes("video") ?? false;

  const isArtwork = isVideo || isImage;
  const src = artworkMedia?.url;
  // SVGs without intrinsic dimensions can report browser default dimensions.
  const canFitArtwork =
    isArtwork && artworkMedia?.mime_type !== "image/svg+xml";
  const [aspectRatio, setAspectRatio] = useState(() =>
    src && canFitArtwork ? getCachedMediaAspectRatio(src) : undefined
  );
  const measuredImage = useRef(false);

  const handleImageLoad = (event: SyntheticEvent<HTMLDivElement>) => {
    const image = event.target;
    if (
      !src ||
      !isImage ||
      !canFitArtwork ||
      !(image instanceof HTMLImageElement)
    ) {
      return;
    }
    const preview = image.closest("[data-drop-image-content]");
    // Use the original when no preview has loaded, then keep the frame stable on HD toggles.
    if (
      preview?.hasAttribute("hidden") ||
      (!preview && measuredImage.current)
    ) {
      return;
    }
    const ratio = rememberMediaAspectRatio(
      src,
      image.naturalWidth,
      image.naturalHeight
    );
    if (ratio !== undefined) measuredImage.current = true;
    setAspectRatio(ratio);
  };

  const handleVideoMetadata = (event: SyntheticEvent<HTMLDivElement>) => {
    const video = event.target;
    if (!src || !canFitArtwork || !(video instanceof HTMLVideoElement)) return;
    setAspectRatio(
      rememberMediaAspectRatio(src, video.videoWidth, video.videoHeight)
    );
  };

  return (
    <div
      data-image-artwork={isImage || undefined}
      data-video-artwork={isVideo || undefined}
      data-mobile-fit-artwork={aspectRatio !== undefined || undefined}
      style={{ "--submission-media-ratio": aspectRatio } as CSSProperties}
      onLoadCapture={handleImageLoad}
      onLoadedMetadataCapture={handleVideoMetadata}
      className={clsx(
        "tw-flex tw-w-full tw-flex-col",
        isArtwork ? videoFrameStyles["artworkStage"] : "lg:tw-min-h-screen"
      )}
    >
      <div
        className={clsx(
          "tw-flex tw-items-center tw-justify-center tw-px-4 tw-py-4 sm:tw-px-6 lg:tw-py-8 xl:tw-px-20",
          isArtwork
            ? "tw-flex-1 [--video-frame-padding:2rem] lg:[--video-frame-padding:4rem]"
            : "lg:tw-flex-1"
        )}
      >
        {artworkMedia && (
          <div
            className={clsx(
              "tw-mx-auto tw-flex tw-w-full tw-items-center tw-justify-center md:tw-max-w-4xl",
              isImage && artworkStyles["submissionImageContainer"]
            )}
          >
            <div
              data-artwork-image-frame={isImage || undefined}
              className={clsx(
                "tw-relative tw-w-full",
                isImage && artworkStyles["submissionImage"],
                !isArtwork &&
                  "tw-h-[clamp(24rem,calc(100dvh-10rem),42rem)] sm:tw-h-[clamp(18rem,75vw,calc(100dvh-8rem))] lg:tw-h-[95vh]"
              )}
            >
              <DropListItemContentMedia
                media_mime_type={artworkMedia.mime_type}
                media_url={artworkMedia.url}
                isCompetitionDrop={true}
                imageScale={ImageScale.AUTOx1080}
                showOriginalQualityToggle={isImage}
                preferHighQualityImage={isImage}
                autoAnimateGif={
                  artworkMedia.mime_type === "image/gif" &&
                  (allowAutomaticOriginal ||
                    isUploadedDropGif(artworkMedia.url))
                }
                imageLoadingLayout="artwork"
                loadStrategy={loadStrategy}
                artworkVideoLayout={isVideo}
                fillVideoContainer={!isVideo}
                videoAlign="center"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
