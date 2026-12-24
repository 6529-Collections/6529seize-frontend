"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import type { FrameWait } from "./SizedFrame";

/** What a frame's cover says, and the link it offers once the wait runs long. */
export interface FrameWaitText {
  readonly loading: string;
  readonly slow: string;
  readonly open: string;
}

/**
 * The quiet line over a frame that has not loaded yet, then, after the
 * twenty seconds the Kept room's checks also wait, a line saying so and the
 * frame's page in a new tab. The Kept room's frames and the token page's
 * live Squiggle use it.
 */
export function FrameCover({
  wait,
  href,
  text,
}: Readonly<{ wait: FrameWait; href: string; text: FrameWaitText }>) {
  const locale = useBrowserLocale();

  return (
    <div
      aria-live="polite"
      className="tw-flex tw-h-full tw-w-full tw-flex-col tw-items-center tw-justify-center tw-gap-1 tw-bg-white tw-p-4 tw-text-center tw-text-sm tw-leading-6 tw-text-iron-600"
    >
      {wait === "loading" ? (
        <p className="tw-m-0">{text.loading}</p>
      ) : (
        <>
          <p className="tw-m-0 tw-text-iron-700">{text.slow}</p>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`tw-inline-flex tw-min-h-11 tw-items-center tw-font-medium tw-text-primary-600 tw-underline tw-decoration-primary-600/40 tw-underline-offset-4 hover:tw-text-primary-500 ${FOCUS_RING}`}
          >
            {text.open}
            <span className="tw-sr-only">
              {` ${t(locale, "museum.squiggle.live.newTab")}`}
            </span>
          </a>
        </>
      )}
    </div>
  );
}
