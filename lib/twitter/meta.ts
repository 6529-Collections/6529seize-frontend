import { loadHtmlMetadata } from "@/lib/security/htmlMetadata";

import { isImageUrl } from "./media-url";

const META_IMAGE_KEYS = new Set([
  "og:image",
  "twitter:image",
  "twitter:image:src",
]);

export const extractMetaImage = (html: string): string | undefined => {
  const imageContent = loadHtmlMetadata(html)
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
  return imageContent && isImageUrl(imageContent) ? imageContent : undefined;
};
