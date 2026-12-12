"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  getBannerColorValue,
  getBannerImageUrl,
} from "@/helpers/profile-banner.helpers";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import type { ContentCid } from "@/lib/identity-content/contentCid";
import {
  readBlockedCids,
  readContentImage,
  readIdentityContent,
  type IdentityContent,
} from "@/lib/identity-content/profileContent";
import type { ChainIdentityRead } from "@/lib/identity-page/chainReads";
import { readsChain, useChainIdentityOf } from "./useIdentityChain";

const KEY = [QueryKey.CHAIN_IDENTITY, "identity-content"] as const;
const BLOCK_LIST_STALE_MS = 5 * 60_000;

/** A document image as the header draws it. */
export type ContentImageView =
  | { readonly kind: "shown"; readonly src: string }
  | { readonly kind: "blocked" }
  | null;

function useContentImage(
  cid: ContentCid | null,
  blocked: ReadonlySet<Hex> | undefined
): ContentImageView {
  const isBlocked = cid !== null && blocked?.has(cid.digest) === true;
  const image = useQuery({
    queryKey: [...KEY, "image", cid?.text ?? null],
    queryFn: ({ signal }) => readContentImage(cid!, blocked!, signal),
    // No image is read before the block list, and a blocked CID never is.
    enabled: cid !== null && blocked !== undefined && !isBlocked,
    // The CID fixes the bytes; a block list change is a new list read.
    staleTime: Infinity,
  });
  const read = isBlocked ? { kind: "blocked" as const } : image.data;
  const src = useObjectUrl(read?.kind === "shown" ? read.blob : null);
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
): {
  readonly content: IdentityContent | null;
  readonly picture: ContentImageView;
  readonly bannerImage: ContentImageView;
} {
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
    // A CID names the same bytes for good.
    staleTime: Infinity,
  });
  let content = initial;
  if (read.isSuccess) {
    content = read.data;
  } else if (chainIdentity !== null && profileRecord === null) {
    content = null;
  }
  const needsImages =
    ready &&
    content !== null &&
    (content.picture !== null || content.bannerImage !== null);
  const blocked = useQuery({
    queryKey: [...KEY, "blocked"],
    queryFn: ({ signal }) => readBlockedCids(signal),
    enabled: needsImages,
    staleTime: BLOCK_LIST_STALE_MS,
  });
  const blockedDigests = needsImages ? blocked.data : undefined;
  return {
    content,
    picture: useContentImage(content?.picture ?? null, blockedDigests),
    bannerImage: useContentImage(content?.bannerImage ?? null, blockedDigests),
  };
}

/** The banner the identity's profile document gives, where it gives one. */
export interface BannerContent {
  readonly colors: IdentityContent["bannerColors"];
  readonly image: ContentImageView;
}

/** The header's picture, banner, About and website, in the order they win. */
export interface HeaderContent {
  readonly banner1Color: string;
  readonly banner2Color: string;
  /** Null where 6529.io's banner is drawn. */
  readonly banner: BannerContent | null;
  /** The document's About; null where 6529.io's is shown. */
  readonly about: string | null;
  /** Whether the header has an About at all. */
  readonly showAbout: boolean;
  /** Null where 6529.io's picture is shown. */
  readonly picture: ContentImageView;
  /** The website to show, or null for none. */
  readonly website: string | null;
}

export interface SiteValues {
  readonly defaultBanner1: string;
  readonly defaultBanner2: string;
  /** Whether 6529.io has an About for the identity. */
  readonly hasAbout: boolean;
  /** 6529.io's website for the identity. */
  readonly website: string | null;
}

/**
 * Which values the header shows. A document the holder signed wins, field
 * by field, over 6529.io's. The import's own version-1 document is a
 * snapshot of 6529.io, so there 6529.io's current values win wherever it
 * has one, and the document only fills what 6529.io lacks. The website is
 * read only from a document the holder signed. Wherever neither has a
 * value, the defaults stand, so nothing goes blank.
 */
export function headerContentOf(
  profile: ApiIdentity,
  site: SiteValues,
  doc: ReturnType<typeof useIdentityContent>
): HeaderContent {
  const content = doc.content;
  const siteFirst = content?.imported === true;
  const siteHasBanner =
    getBannerImageUrl(profile.banner1) !== null ||
    getBannerColorValue(profile.banner1) !== null;
  const docBanner =
    content !== null &&
    (content.bannerColors !== null || content.bannerImage !== null) &&
    !(siteFirst && siteHasBanner)
      ? content
      : null;
  const [banner1Color, banner2Color] = docBanner?.bannerColors ?? [
    getBannerColorValue(profile.banner1) ?? site.defaultBanner1,
    getBannerColorValue(profile.banner2) ?? site.defaultBanner2,
  ];
  const about = siteFirst && site.hasAbout ? null : (content?.about ?? null);
  return {
    banner1Color,
    banner2Color,
    banner: docBanner
      ? { colors: docBanner.bannerColors, image: doc.bannerImage }
      : null,
    about,
    showAbout: site.hasAbout || about !== null,
    picture: siteFirst && profile.pfp ? null : doc.picture,
    website: content?.website ?? site.website,
  };
}

export function useHeaderContent(
  profile: ApiIdentity,
  site: SiteValues,
  initial: IdentityContent | null = null
): HeaderContent {
  return headerContentOf(profile, site, useIdentityContent(profile, initial));
}
