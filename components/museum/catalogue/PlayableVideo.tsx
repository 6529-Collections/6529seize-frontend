"use client";
import { formatWorkCaption, type ArtworkCaption } from "./workCaption";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useRef, useState } from "react";
import "@/i18n/namespaces/museum-catalogue";
import { t } from "@/i18n/messages";
import type { CatalogueImage } from "@/lib/museum/catalogue/types";
import { QUIET_BUTTON } from "./styles";
import { useVerifiedImage } from "./verifiedImage";

/** One empty list, so a work with no still does not restart the check each render. */
const NO_DERIVATIVES: CatalogueImage["derivatives"] = [];

/**
 * A moving-image work: the token's video with the browser's controls, sound
 * off until the visitor turns it on. The poster is the work's still, shown
 * only once its bytes pass the check. Full screen sits under its left edge,
 * as on every work.
 */
/**
 * The `type` a source declares. A browser skips a source whose type it calls
 * unplayable, and Chrome and Firefox say so of `video/quicktime`, though such
 * files are usually H.264 they play; for it, let the browser sniff the file.
 */
function sourceType(mediaType: string | null): string | undefined {
  if (mediaType === null) return undefined;
  return mediaType.toLowerCase().startsWith("video/quicktime")
    ? undefined
    : mediaType;
}

export function PlayableVideo({
  src,
  mediaType,
  caption: sourceCaption,
  poster,
}: Readonly<{
  /** The video: an allowed media host, or the Museum's IPFS gateway. */
  src: string;
  mediaType: string | null;
  /** "Artist, Title, date", for the video's accessible name. */
  caption: ArtworkCaption;
  /** The work's still, for the poster frame and the proportions. */
  poster: CatalogueImage | null;
}>) {
  const locale = useBrowserLocale();
  const caption = formatWorkCaption(sourceCaption, locale);

  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const { state } = useVerifiedImage(
    poster?.derivatives ?? NO_DERIVATIVES,
    frame,
    {
      eager: true,
      minWidth: Number.POSITIVE_INFINITY,
    }
  );
  const ratio = poster?.aspectRatio ?? 16 / 9;
  const fullScreen = () => {
    const element = video.current;
    if (element === null || typeof element.requestFullscreen !== "function") {
      setFailed(true);
      return;
    }
    element.requestFullscreen().catch(() => setFailed(true));
  };
  return (
    <figure
      className="tw-m-0 tw-mx-auto tw-w-full"
      style={{ maxWidth: `min(100%, calc(80svh * ${ratio}))` }}
    >
      <div
        ref={frame}
        className="tw-relative tw-w-full tw-overflow-hidden tw-bg-black"
        style={{ aspectRatio: ratio }}
      >
        <video
          ref={video}
          controls
          muted
          playsInline
          preload="metadata"
          poster={state.kind === "verified" ? state.url : undefined}
          aria-label={t(locale, "museum.catalogue.work.viewer.video", {
            caption,
          })}
          className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain"
        >
          <source src={src} type={sourceType(mediaType)} />
        </video>
      </div>
      <figcaption className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-sm tw-leading-6">
        <button type="button" onClick={fullScreen} className={QUIET_BUTTON}>
          <ArrowsPointingOutIcon aria-hidden="true" className="tw-size-4" />
          {t(locale, "museum.catalogue.shell.viewer.open")}
        </button>
        {failed ? (
          <span role="status" className="tw-text-iron-400">
            {t(locale, "museum.catalogue.shell.live.fullScreenUnavailable")}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
