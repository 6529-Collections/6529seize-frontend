import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-media";
import { getMediaPlaybackUrl } from "./mediaPlaybackUrl";

// Keep local file references relative. Validate the final gateway URL as well
// as ordinary uploads before giving it to the native player.
function audioSource(stored: string): string | null {
  const value = getMediaPlaybackUrl(stored).trim();
  if (!value || /[<>"`]/u.test(value)) {
    return null;
  }
  try {
    const url = new URL(value, "https://relative.invalid/");
    if (url.username || url.password) {
      return null;
    }
    if (
      url.protocol !== "https:" &&
      url.protocol !== "http:" &&
      url.protocol !== "blob:"
    ) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export default function DropListItemContentMediaAudio({
  src,
}: {
  readonly src: string;
}) {
  const locale = useBrowserLocale();
  const playable = audioSource(src);
  const unsupported = t(locale, "dropMedia.audio.unsupported");
  if (playable === null) {
    return <span>{unsupported}</span>;
  }
  return (
    <div className="tw-w-full">
      <audio controls preload="metadata" className="tw-w-full">
        <source src={playable} type="audio/mpeg" />
        {unsupported}
      </audio>
    </div>
  );
}
