import { matchesDomainOrSubdomain } from "@/lib/url/domains";

// X currently uses the same ID for a GIF's thumbnail and silent MP4.
// Only copy the ID. Never forward a preload's host, path or query.
const GIF_THUMBNAIL =
  /^https:\/\/pbs\.twimg\.com\/tweet_video_thumb\/([A-Za-z0-9_-]{15})(?:\.(?:jpg|png|webp)|\?format=(?:jpg|png|webp)&name=(?:small|medium|large|orig))?$/u;

export function getGifVideoUrl(posterUrl: string): string | undefined {
  const id = GIF_THUMBNAIL.exec(posterUrl)?.[1];
  return id ? `https://video.twimg.com/tweet_video/${id}.mp4` : undefined;
}

export function getSmallGifPosterUrl(posterUrl?: string): string | undefined {
  if (!posterUrl || posterUrl.endsWith("&name=small")) return undefined;
  const id = GIF_THUMBNAIL.exec(posterUrl)?.[1];
  return id
    ? `https://pbs.twimg.com/tweet_video_thumb/${id}?format=webp&name=small`
    : undefined;
}

export const isImageUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    const pathname = url.pathname.toLowerCase();
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      url.hostname === "video.twimg.com" ||
      pathname.startsWith("/profile_images/") ||
      pathname.startsWith("/profile_banners/")
    )
      return false;
    return (
      matchesDomainOrSubdomain(url.hostname, "twimg.com") ||
      pathname.endsWith(".jpg") ||
      pathname.endsWith(".jpeg") ||
      pathname.endsWith(".png") ||
      pathname.endsWith(".webp")
    );
  } catch {
    return false;
  }
};

export const isTwitterMediaUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      matchesDomainOrSubdomain(url.hostname, "twimg.com")
    );
  } catch {
    return false;
  }
};

export const isSafeTwitterImageUrl = (value: string): boolean =>
  isTwitterMediaUrl(value) && isImageUrl(value);
