"use client";

import { useQuery } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  getBannerColorValue,
  getBannerImageUrl,
} from "@/helpers/profile-banner.helpers";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { isBlocked, type BlockList } from "@/lib/identity-content/blockList";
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

/**
 * A document image as the header draws it: its bytes, "blocked", or
 * "none" where the holder's document names no picture. Null where
 * 6529.io's own image is drawn.
 */
export type ContentImageView =
  | { readonly kind: "shown"; readonly src: string }
  | { readonly kind: "blocked" }
  | { readonly kind: "none" }
  | null;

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
    // The CID fixes the bytes; a block list change is a new list read.
    staleTime: Infinity,
  });
  const read = listed ? { kind: "blocked" as const } : image.data;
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
  const blockList = needsImages ? blocked.data : undefined;
  return {
    content,
    picture: useContentImage(content?.picture ?? null, blockList),
    bannerImage: useContentImage(content?.bannerImage ?? null, blockList),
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
  /** The document's About; null where 6529.io's is shown, or none is. */
  readonly about: string | null;
  /** Whether the header has an About at all. */
  readonly showAbout: boolean;
  /** Null where 6529.io's picture is shown; "none" where none is. */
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

type DocumentRead = ReturnType<typeof useIdentityContent>;

/** 6529.io's banner colours, or the defaults where it has none. */
function siteColors(
  profile: ApiIdentity,
  site: SiteValues
): readonly [string, string] {
  return [
    getBannerColorValue(profile.banner1) ?? site.defaultBanner1,
    getBannerColorValue(profile.banner2) ?? site.defaultBanner2,
  ];
}

function headerOf(
  [banner1Color, banner2Color]: readonly [string, string],
  values: Omit<HeaderContent, "banner1Color" | "banner2Color" | "showAbout">
): HeaderContent {
  return {
    banner1Color,
    banner2Color,
    ...values,
    showAbout: values.about !== null,
  };
}

/**
 * A document the holder signed is complete: each part comes from it, and
 * a part it leaves out is empty, with nothing of 6529.io's in its place.
 * Only a picture or banner it names in a form this page doesn't read,
 * such as the URL the move from 6529.io copied, leaves 6529.io's own; and
 * until its image is read, or where it can't be, 6529.io's own shows.
 */
function signedContentOf(
  profile: ApiIdentity,
  site: SiteValues,
  content: IdentityContent,
  doc: DocumentRead
): HeaderContent {
  let banner: BannerContent | null = null;
  let colors = siteColors(profile, site);
  if (content.bannerColors !== null || content.bannerImage !== null) {
    banner = { colors: content.bannerColors, image: doc.bannerImage };
    colors = content.bannerColors ?? colors;
  } else if (!content.siteBanner) {
    colors = [site.defaultBanner1, site.defaultBanner2];
    banner = { colors, image: null };
  }
  let picture: ContentImageView = null;
  if (content.picture !== null) {
    picture = doc.picture;
  } else if (!content.sitePicture) {
    picture = { kind: "none" };
  }
  return headerOf(colors, {
    banner,
    about: content.about,
    picture,
    website: content.website,
  });
}

/**
 * The import's own version-1 document is a snapshot of 6529.io, so 6529.io's
 * current values win wherever it has one, and the document only fills
 * what 6529.io lacks. Its website is never read.
 */
function importedContentOf(
  profile: ApiIdentity,
  site: SiteValues,
  content: IdentityContent,
  doc: DocumentRead
): HeaderContent {
  const siteHasBanner =
    getBannerImageUrl(profile.banner1) !== null ||
    getBannerColorValue(profile.banner1) !== null;
  const docBanner =
    !siteHasBanner &&
    (content.bannerColors !== null || content.bannerImage !== null);
  const about = site.hasAbout ? null : content.about;
  return {
    ...headerOf(
      (docBanner ? content.bannerColors : null) ?? siteColors(profile, site),
      {
        banner: docBanner
          ? { colors: content.bannerColors, image: doc.bannerImage }
          : null,
        about,
        picture: profile.pfp ? null : doc.picture,
        website: site.website,
      }
    ),
    showAbout: site.hasAbout || about !== null,
  };
}

/**
 * Which values the header shows: a document the holder signed, whole; the
 * import's own document under 6529.io's current values; or, with no
 * document, 6529.io's values.
 */
export function headerContentOf(
  profile: ApiIdentity,
  site: SiteValues,
  doc: DocumentRead
): HeaderContent {
  const content = doc.content;
  if (content === null) {
    return {
      ...headerOf(siteColors(profile, site), {
        banner: null,
        about: null,
        picture: null,
        website: site.website,
      }),
      showAbout: site.hasAbout,
    };
  }
  return content.imported
    ? importedContentOf(profile, site, content, doc)
    : signedContentOf(profile, site, content, doc);
}

export function useHeaderContent(
  profile: ApiIdentity,
  site: SiteValues,
  initial: IdentityContent | null = null
): HeaderContent {
  return headerContentOf(profile, site, useIdentityContent(profile, initial));
}
