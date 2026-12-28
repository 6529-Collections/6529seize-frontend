"use client";

import { useQuery } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { isBlocked, type BlockList } from "@/lib/identity-content/blockList";
import type { ContentCid } from "@/lib/identity-content/contentCid";
import type { ContentImageView } from "@/lib/identity-content/headerContent";
import {
  readBlockedCids,
  readContentImage,
} from "@/lib/identity-content/profileContent";

export const IDENTITY_CONTENT_KEY = [
  QueryKey.CHAIN_IDENTITY,
  "identity-content",
] as const;
const BLOCK_LIST_STALE_MS = 5 * 60_000;

function useContentImage(
  cid: ContentCid | null,
  blocked: BlockList | undefined
): ContentImageView {
  const listed =
    cid !== null && blocked !== undefined && isBlocked(blocked, cid.digest);
  const image = useQuery({
    queryKey: [...IDENTITY_CONTENT_KEY, "image", cid?.text ?? null],
    queryFn: ({ signal }) => readContentImage(cid!, blocked!, signal),
    // No image is read before the block list, and a blocked CID never is.
    enabled: cid !== null && blocked !== undefined && !listed,
    // The provider can resume serving previously missing images.
    staleTime: BLOCK_LIST_STALE_MS,
  });
  const read = blocked === undefined ? undefined : image.data;
  const src = useObjectUrl(
    !listed && read?.kind === "shown" ? read.blob : null
  );
  if (listed) return { kind: "blocked" };
  if (read?.kind === "blocked") {
    return read;
  }
  return src === null ? null : { kind: "shown", src };
}

export function useIdentityImages(
  picture: ContentCid | null,
  bannerImage: ContentCid | null
) {
  const needsImages = picture !== null || bannerImage !== null;
  const blocked = useQuery({
    queryKey: [...IDENTITY_CONTENT_KEY, "blocked"],
    queryFn: ({ signal }) => readBlockedCids(signal),
    enabled: needsImages,
    staleTime: BLOCK_LIST_STALE_MS,
    refetchInterval: BLOCK_LIST_STALE_MS,
  });
  const blockList = needsImages && !blocked.isError ? blocked.data : undefined;
  return {
    picture: useContentImage(picture, blockList),
    bannerImage: useContentImage(bannerImage, blockList),
  };
}
