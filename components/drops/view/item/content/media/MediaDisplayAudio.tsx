import DropListItemContentMediaAudio from "./DropListItemContentMediaAudio";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import React from "react";

/**
 * Audio display component without interactive modal functionality.
 * Based on DropListItemContentMediaAudio but with optional controls.
 */
function MediaDisplayAudio({
  src,
  showControls = false,
}: {
  readonly src: string;
  readonly showControls?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-h-full tw-w-full">
      {showControls ? (
        <DropListItemContentMediaAudio src={src} />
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
