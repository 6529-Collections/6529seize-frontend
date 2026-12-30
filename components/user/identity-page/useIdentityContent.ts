"use client";

import { useQuery } from "@tanstack/react-query";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import {
  IDENTITY_CONTENT_KEY,
  useIdentityImages,
} from "@/hooks/useIdentityImages";
import {
  headerContentOf,
  type DocumentRead,
  type HeaderContent,
  type SiteValues,
} from "@/lib/identity-content/headerContent";
import {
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
): DocumentRead & {
  readonly isResolved: boolean;
  readonly readFailure?: {
    readonly retry: () => Promise<unknown>;
    readonly isFetching: boolean;
  };
} {
  const ready = useHasHydrated();
  const identity = useChainIdentityOf(profile);
  const chainIdentity: ChainIdentityRead | null = ready
    ? (identity.data ?? null)
    : null;
  const profileRecord = chainIdentity?.profile ?? null;
  const read = useQuery({
    queryKey: [
      ...IDENTITY_CONTENT_KEY,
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
  const needsDocument = read.isEnabled && profileRecord?.docCid !== "0x";
  const isResolved =
    ready &&
    (!identity.isEnabled || identity.isSuccess) &&
    (!needsDocument || (read.isSuccess && read.data !== null));
  const result = { content, ...images, isResolved };
  if (!ready || isResolved) return result;

  // A named but unavailable document is different from having no document.
  if (identity.isEnabled && identity.isError) {
    return {
      ...result,
      readFailure: { retry: identity.refetch, isFetching: identity.isFetching },
    };
  }
  if (
    needsDocument &&
    (read.isError || (read.isSuccess && read.data === null))
  ) {
    return {
      ...result,
      readFailure: { retry: read.refetch, isFetching: read.isFetching },
    };
  }
  return result;
}

export function useHeaderContent(
  profile: ApiIdentity,
  site: SiteValues,
  initial: IdentityContent | null = null
): HeaderContent {
  return headerContentOf(profile, site, useIdentityContent(profile, initial));
}
