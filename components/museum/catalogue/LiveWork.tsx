"use client";
import { formatWorkCaption, type ArtworkCaption } from "./workCaption";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useId, useRef, useState } from "react";
import "@/i18n/namespaces/museum-catalogue";
import { t } from "@/i18n/messages";
import { QUIET_BUTTON, TEXT_LINK } from "./styles";

interface LiveWorkProps {
  /** The page to frame, already checked with `liveFrameUrl` (./liveFrame). */
  readonly src: string;
  /** "Artist, Title, date", for the frame's accessible name. */
  readonly caption: ArtworkCaption;
  /**
   * `generator`: a generative work running live, linked as "Generator page".
   * `html`: an HTML work such as a book, linked as "Full page".
   */
  readonly kind?: "generator" | "html";
  /** Width / height of the frame; square when not recorded. */
  readonly aspectRatio?: number | null;
  /** How to use the work, from its record: set under the controls and read with the frame. */
  readonly instructions?: string | null;
}

/**
 * A work that runs in the browser, shown in a sandboxed frame (scripts
 * only, no same-origin access, no navigation of the page), with Full screen
 * under its left edge and a link to the page it runs from. When its record
 * says how to use it, that line sits under the controls and describes the
 * frame to assistive technology.
 */
export function LiveWork({
  src,
  caption: sourceCaption,
  kind = "generator",
  aspectRatio = null,
  instructions = null,
}: LiveWorkProps) {
  const locale = useBrowserLocale();
  const caption = formatWorkCaption(sourceCaption, locale);

  const frame = useRef<HTMLDivElement>(null);
  const instructionsId = useId();
  const [failed, setFailed] = useState(false);
  const ratio = aspectRatio !== null && aspectRatio > 0 ? aspectRatio : 1;
  const fullScreen = () => {
    const element = frame.current;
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
        <iframe
          src={src}
          title={
            kind === "html"
              ? t(locale, "museum.catalogue.work.viewer.htmlTitle", { caption })
              : t(locale, "museum.catalogue.shell.live.frameTitle", { caption })
          }
          aria-describedby={instructions === null ? undefined : instructionsId}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          allow="fullscreen"
          className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
        />
      </div>
      <figcaption className="tw-mt-3 tw-text-sm tw-leading-6">
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2">
          <button type="button" onClick={fullScreen} className={QUIET_BUTTON}>
            <ArrowsPointingOutIcon aria-hidden="true" className="tw-size-4" />
            {t(locale, "museum.catalogue.shell.live.fullScreen")}
          </button>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className={TEXT_LINK}
          >
            {kind === "html"
              ? t(locale, "museum.catalogue.work.viewer.htmlPage")
              : t(locale, "museum.catalogue.shell.live.open")}
            <span className="tw-sr-only">
              {` ${t(locale, "museum.catalogue.shell.newTab")}`}
            </span>
          </a>
          {failed ? (
            <span role="status" className="tw-text-iron-400">
              {t(locale, "museum.catalogue.shell.live.fullScreenUnavailable")}
            </span>
          ) : null}
        </div>
        {instructions === null ? null : (
          <p
            id={instructionsId}
            className="tw-m-0 tw-mt-3 tw-max-w-2xl tw-text-iron-300"
          >
            {instructions}
          </p>
        )}
      </figcaption>
    </figure>
  );
}
