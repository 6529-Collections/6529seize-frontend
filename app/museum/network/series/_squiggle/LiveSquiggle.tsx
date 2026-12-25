"use client";
import {
  useMuseumLabel,
  type LabelText,
} from "@/components/museum/catalogue/MuseumLanguage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useRef, useState } from "react";
import { QUIET_BUTTON, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { FrameCover } from "./FrameCover";
import { CHECK_TIMEOUT_MS } from "./kept/chain";
import { SizedFrame } from "./SizedFrame";

/**
 * A Chromie Squiggle running live: the on-chain script and p5.js 1.0.0 from
 * the Museum's copies on IPFS, in a sandboxed frame (scripts only, no access
 * to this page). It starts still, as the script does; a click or tap sets
 * the colours moving. Until the frame loads, a line says the Squiggle is
 * coming from IPFS; after twenty seconds, that it has not, with the viewer's
 * page in a new tab.
 */
export function LiveSquiggle({
  src,
  title: labelText,
  showInstructions = true,
}: Readonly<{
  /** The viewer's address on an IPFS gateway, with `#token=…&hash=…`. */
  src: string;
  /** The frame's accessible name. */
  title: LabelText;
  showInstructions?: boolean;
}>) {
  const title = useMuseumLabel(labelText);
  const locale = useBrowserLocale();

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
    <figure className="tw-m-0 tw-w-full">
      <div
        ref={frame}
        className="tw-relative tw-aspect-[3/2] tw-w-full tw-overflow-hidden tw-bg-white"
      >
        <SizedFrame
          src={src}
          title={title}
          timeoutMs={CHECK_TIMEOUT_MS}
          cover={(wait) => (
            <FrameCover
              wait={wait}
              href={src}
              text={{
                loading: t(locale, "museum.squiggle.live.loading"),
                slow: t(locale, "museum.squiggle.live.slow"),
                open: t(locale, "museum.squiggle.live.open"),
              }}
            />
          )}
        />
      </div>
      <figcaption className="tw-mt-3 tw-flex tw-flex-col tw-gap-2 tw-text-sm tw-leading-6">
        {showInstructions ? (
          <span className="tw-text-iron-300">
            {t(locale, "museum.squiggle.live.instructions")}
            {/* Keys help only where there is a keyboard to hand: a fine pointer (mouse or trackpad). */}
            <span className="tw-hidden [@media(pointer:fine)]:tw-inline">
              {` ${t(locale, "museum.squiggle.live.keys")}`}
            </span>
          </span>
        ) : null}
        <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2">
          <button type="button" onClick={fullScreen} className={QUIET_BUTTON}>
            <ArrowsPointingOutIcon aria-hidden="true" className="tw-size-4" />
            {t(locale, "museum.squiggle.live.fullScreen")}
          </button>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className={TEXT_LINK}
          >
            {t(locale, "museum.squiggle.live.open")}
            <span className="tw-sr-only">
              {` ${t(locale, "museum.squiggle.live.newTab")}`}
            </span>
          </a>
          {failed ? (
            <span role="status" className="tw-text-iron-400">
              {t(locale, "museum.squiggle.live.fullScreenUnavailable")}
            </span>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}
