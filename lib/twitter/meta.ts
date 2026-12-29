import {
  loadHtmlMetadata,
  type HtmlMetadata,
} from "@/lib/security/htmlMetadata";

import { getGifVideoUrl, isImageUrl } from "./media-url";
import type { TweetPreview, TweetPreviewMedia } from "./types";
import { extractTweetId } from "./url";

const META_IMAGE_KEYS = new Set([
  "og:image",
  "twitter:image",
  "twitter:image:src",
]);

function findGifPreload(metadata: HtmlMetadata): TweetPreviewMedia | undefined {
  let gif: TweetPreviewMedia | undefined;
  for (const { tagName, attributes } of metadata) {
    if (
      tagName !== "link" ||
      attributes.get("rel")?.toLowerCase() !== "preload" ||
      attributes.get("as")?.toLowerCase() !== "image"
    ) {
      continue;
    }
    const posterUrl = attributes.get("href") ?? "";
    if (
      /^https:\/\/pbs\.twimg\.com\/(?:media|ext_tw_video_thumb|amplify_video_thumb)\//u.test(
        posterUrl
      )
    ) {
      return undefined;
    }
    const videoUrl = getGifVideoUrl(posterUrl);
    if (!videoUrl) continue;
    if (gif && gif.videoUrl !== videoUrl) return undefined;
    gif = { type: "video", isAnimatedGif: true, posterUrl, videoUrl };
  }
  return gif;
}

export function extractTweetMedia(
  html: string,
  preview: TweetPreview
): TweetPreviewMedia | undefined {
  const metadata = loadHtmlMetadata(html);
  const pageUrl = metadata
    .find(
      ({ tagName, attributes }) =>
        tagName === "meta" &&
        attributes.get("property")?.toLowerCase() === "og:url"
    )
    ?.attributes.get("content");
  if (pageUrl && extractTweetId(pageUrl) !== preview.tweetId) return undefined;

  const imageUrl = metadata
    .find(({ tagName, attributes }) => {
      if (tagName !== "meta") {
        return false;
      }
      const key = (
        attributes.get("property") ?? attributes.get("name")
      )?.toLowerCase();
      return (
        key !== undefined &&
        META_IMAGE_KEYS.has(key) &&
        !!attributes.get("content")
      );
    })
    ?.attributes.get("content")
    ?.trim();
  if (!imageUrl) return undefined;
  if (isImageUrl(imageUrl)) return { type: "image", imageUrl };

  // Only a post with its own attachment and matching generated preview
  // can use the page's preload. A quote alone has no media link.
  if (
    !preview.mediaLink ||
    imageUrl !== `https://jf.x.com/images/media-preview/${preview.tweetId}` ||
    extractTweetId(preview.url) !== preview.tweetId
  ) {
    return undefined;
  }
  return findGifPreload(metadata) ?? { type: "image", imageUrl };
}
