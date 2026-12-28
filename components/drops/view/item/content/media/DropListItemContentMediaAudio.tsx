import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-media";
import { getMediaPlaybackUrl } from "./mediaPlaybackUrl";

const RELATIVE_BASE = "https://relative.invalid/";
const SCHEME = /^[a-z][a-z\d+.-]*:/iu;

function serializeAudioUrl(url: URL, value: string): string {
  if (SCHEME.test(value)) return url.href;
  if (value.startsWith("//")) return url.href.slice(url.protocol.length);

  // A path can be relative to a nested Wave. Serialize its segments without
  // resolving leading parent directories against the temporary base.
  const [path = ""] = value.split(/[?#]/u, 1);
  const pathname = path
    .split("/")
    .map((segment) => new URL(`_${segment}`, RELATIVE_BASE).pathname.slice(2))
    .join("/");
  return `${pathname}${url.search}${url.hash}`;
}

// Keep local file references relative. Validate the final gateway URL as well
// as ordinary uploads before giving it to the native player.
function audioSource(stored: string): string | null {
  const value = getMediaPlaybackUrl(stored).trim();
  if (!value || /[\\\t\r\n<>"`]/u.test(value)) {
    return null;
  }
  try {
    const url = new URL(value, RELATIVE_BASE);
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
    // Encode the entire media reference, including query and fragment. Preserve
    // IPv6 brackets and existing percent escapes in signed playback URLs.
    return encodeURI(serializeAudioUrl(url, value))
      .replaceAll("%5B", "[")
      .replaceAll("%5D", "]")
      .replaceAll(/%25([\da-f]{2})/giu, "%$1");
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
