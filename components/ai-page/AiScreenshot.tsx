import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import type { AiScreenshotSlot } from "@/lib/ai-page/screenshots";
import AiZoomPicture, { type AiZoomText } from "./AiZoomPicture";

/** The zoom's words, in the current page language. */
export function aiZoomText(locale: MessageLocale = DEFAULT_LOCALE): AiZoomText {
  return {
    open: t(locale, "ai.use.zoom"),
    close: t(locale, "ai.use.zoomClose"),
    title: t(locale, "ai.download.windowTitle"),
    hint: t(locale, "ai.use.zoomHint"),
  };
}

/**
 * A screenshot of the app in its window frame, with a one-line caption
 * saying what moment it shows. Where the slot has a phone-width capture,
 * a phone shows that one instead.
 */
export default function AiScreenshot({
  locale = DEFAULT_LOCALE,
  slot,
  alt,
  phoneAlt,
  caption,
}: {
  readonly locale?: MessageLocale | undefined;
  readonly slot: AiScreenshotSlot;
  /** What the screenshot shows, for screen readers. */
  readonly alt: string;
  /** What the phone's picture shows, where it shows something else. */
  readonly phoneAlt?: string | undefined;
  /** The moment it shows, in a line under it. */
  readonly caption: string;
}) {
  const text = aiZoomText(locale);
  return (
    <figure className="tw-m-0 tw-flex tw-flex-col tw-gap-3">
      {slot.phone ? (
        <>
          <div className="max-sm:tw-hidden">
            <AiZoomPicture image={slot.image} alt={alt} text={text} />
          </div>
          <div className="sm:tw-hidden">
            <AiZoomPicture
              image={slot.phone}
              alt={phoneAlt ?? alt}
              text={text}
              fill
            />
          </div>
        </>
      ) : (
        <AiZoomPicture
          image={slot.image}
          alt={alt}
          phoneAlt={phoneAlt}
          text={text}
        />
      )}
      <figcaption className="tw-text-center tw-text-[13px] tw-leading-5 tw-text-iron-400">
        {caption}
      </figcaption>
    </figure>
  );
}
