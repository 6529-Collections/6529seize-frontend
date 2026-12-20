import "@/i18n/namespaces/drop-media";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import React from "react";
import { getMediaPlaybackUrl } from "./mediaPlaybackUrl";

/**
 * Audio display component without interactive modal functionality.
 * Based on DropListItemContentMediaAudio but with optional controls.
 */
function MediaDisplayAudio({
  src: storedSrc,
  showControls = false,
}: {
  readonly src: string;
  readonly showControls?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  // A stored first-party gateway link plays from the configured endpoint.
  const src = getMediaPlaybackUrl(storedSrc);
  return (
    <div className="tw-h-full tw-w-full">
      {showControls ? (
        <audio controls preload="metadata" className="tw-w-full">
          <source src={src} type="audio/mpeg" />
          {t(locale, "dropMedia.audio.unsupported")}
        </audio>
      ) : (
        <div className="tw-bg-iron-850 tw-flex tw-items-center tw-justify-center tw-rounded-lg tw-p-2">
          <span className="tw-text-xs tw-text-iron-400">
            {t(locale, "competitions.media.AUDIO")}
          </span>
        </div>
      )}
    </div>
  );
}

export default React.memo(MediaDisplayAudio);
