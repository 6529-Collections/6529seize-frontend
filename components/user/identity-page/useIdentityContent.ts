"use client";

import { useQuery } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { isBlocked, type BlockList } from "@/lib/identity-content/blockList";
import type { ContentCid } from "@/lib/identity-content/contentCid";
import {
  headerContentOf,
  type ContentImageView,
  type DocumentRead,
  type HeaderContent,
  type SiteValues,
} from "@/lib/identity-content/headerContent";
import {
  readBlockedCids,
  readContentImage,
  readIdentityContent,
  type IdentityContent,
} from "@/lib/identity-content/profileContent";
import type { ChainIdentityRead } from "@/lib/identity-page/chainReads";
import { readsChain, useChainIdentityOf } from "./useIdentityChain";

export {
  type BannerContent,
  type ContentImageView,
  type HeaderContent,
  type SiteValues,
} from "@/lib/identity-content/headerContent";

const KEY = [QueryKey.CHAIN_IDENTITY, "identity-content"] as const;
const BLOCK_LIST_STALE_MS = 5 * 60_000;

function useContentImage(
  cid: ContentCid | null,
  blocked: BlockList | undefined
): ContentImageView {
  const listed =
    cid !== null && blocked !== undefined && isBlocked(blocked, cid.digest);
  const image = useQuery({
    queryKey: [...KEY, "image", cid?.text ?? null],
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

/**
 * What the identity's profile document gives the header: its content, and
 * its picture and banner image once read and checked. Null until the
 * document is read, or where the chain names none.
 *
 * `initial` is the document as the server read it for the page, so the
 * server's HTML and the first render in the browser agree, and nothing
 * moves after hydration. The browser's own read replaces it once done.
 */
export function useIdentityContent(
  profile: ApiIdentity,
  initial: IdentityContent | null = null
): DocumentRead {
  const ready = useHasHydrated();
  const identity = useChainIdentityOf(profile);
  const chainIdentity: ChainIdentityRead | null = ready
    ? (identity.data ?? null)
    : null;
  const profileRecord = chainIdentity?.profile ?? null;
  const read = useQuery({
    queryKey: [
      ...KEY,
      "doc",
      chainIdentity?.principalId ?? null,
      profileRecord?.docCid ?? null,
      profileRecord?.version ?? null,
    ],
    queryFn: ({ signal }) => readIdentityContent(chainIdentity!, signal),
    enabled: readsChain() && profileRecord !== null,
    // A missing document or unknown import height may resolve later.
    staleTime: 60_000,
  });
  let content = initial;
  if (read.isSuccess) {
    content = read.data;
  } else if (chainIdentity !== null && profileRecord === null) {
    content = null;
  }
  const images = useIdentityImages(
    ready ? (content?.picture ?? null) : null,
    ready ? (content?.bannerImage ?? null) : null
  );
  return { content, ...images };
}

export function useIdentityImages(
  picture: ContentCid | null,
  bannerImage: ContentCid | null
) {
  const needsImages = picture !== null || bannerImage !== null;
  const blocked = useQuery({
    queryKey: [...KEY, "blocked"],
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

export function useHeaderContent(
  profile: ApiIdentity,
  site: SiteValues,
  initial: IdentityContent | null = null
): HeaderContent {
  return headerContentOf(profile, site, useIdentityContent(profile, initial));
}
