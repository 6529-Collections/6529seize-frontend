import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-media";
import { getMediaPlaybackUrl } from "./mediaPlaybackUrl";

export default function DropListItemContentMediaAudio({
  src,
}: {
  readonly src: string;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-w-full">
      <audio controls preload="metadata" className="tw-w-full">
        <source src={getMediaPlaybackUrl(src)} type="audio/mpeg" />
        {t(locale, "dropMedia.audio.unsupported")}
      </audio>
    </div>
  );
}
