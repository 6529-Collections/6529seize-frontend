"use client";

import { useRef, useState } from "react";
import "@/i18n/namespaces/museum-catalogue";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { QUIET_BUTTON, TEXT_LINK } from "./styles";

const locale = DEFAULT_LOCALE;

interface LiveWorkProps {
  /** The generator page, already checked with `liveFrameUrl` (./liveFrame). */
  readonly src: string;
  /** "Artist, Title, date", for the frame's accessible name. */
  readonly caption: string;
}

/**
 * A generative work shown as it runs: the token's generator page in a
 * sandboxed frame (scripts only, no same-origin access, no navigation of the
 * page), square by default, with full screen and a link to the generator.
 */
export function LiveWork({ src, caption }: LiveWorkProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const fullScreen = () => {
    const element = frame.current;
    if (element === null || typeof element.requestFullscreen !== "function") {
      setFailed(true);
      return;
    }
    element.requestFullscreen().catch(() => setFailed(true));
  };
  return (
    <figure className="tw-m-0">
      <div
        ref={frame}
        className="tw-relative tw-mx-auto tw-aspect-square tw-w-full tw-max-w-[min(100%,80vh)] tw-overflow-hidden tw-bg-black"
      >
        <iframe
          src={src}
          title={t(locale, "museum.catalogue.shell.live.frameTitle", { caption })}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          allow="fullscreen"
          className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
        />
      </div>
      <figcaption className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-sm tw-leading-6">
        <button
          type="button"
          onClick={fullScreen}
          className={QUIET_BUTTON}
        >
          {t(locale, "museum.catalogue.shell.live.fullScreen")}
        </button>
        <a href={src} rel="noreferrer" className={TEXT_LINK}>
          {t(locale, "museum.catalogue.shell.live.open")}
        </a>
        {failed ? (
          <span role="status" className="tw-text-iron-400">
            {t(locale, "museum.catalogue.shell.live.fullScreenUnavailable")}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
