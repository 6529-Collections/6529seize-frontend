"use client";

import { toLoadableImageUrl } from "@/lib/media/loadable-image-url";

export const resolveIpfsUrlSync = (url: string) => {
  try {
    return toLoadableImageUrl(url) ?? url;
  } catch (error) {
    console.error("Error resolving IPFS URL", error);
    return url;
  }
};

export const resolveIpfsUrl = (url: string) => {
  return resolveIpfsUrlSync(url);
};
