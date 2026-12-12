"use client";

import { useQuery } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import type { ContentCid } from "@/lib/identity-content/contentCid";
import {
  readBlockedCids,
  readContentImage,
  readIdentityContent,
  type IdentityContent,
} from "@/lib/identity-content/profileContent";
import type { ChainIdentityRead } from "@/lib/identity-page/chainReads";
import { getBannerColorValue } from "@/helpers/profile-banner.helpers";
import { readsChain, useChainIdentityOf } from "./useIdentityChain";
import { useHasHydrated } from "@/hooks/useHasHydrated";

const KEY = [QueryKey.CHAIN_IDENTITY, "identity-content"] as const;
const BLOCK_LIST_STALE_MS = 5 * 60_000;

/** A document image as the header draws it. */
export type ContentImageView =
  | { readonly kind: "shown"; readonly src: string }
  | { readonly kind: "blocked" }
  | null;

function useContentImage(
  cid: ContentCid | null,
  blocked: ReadonlySet<string> | undefined
): ContentImageView {
  const image = useQuery({
    queryKey: [...KEY, "image", cid?.text ?? null],
    queryFn: ({ signal }) => readContentImage(cid!, blocked!, signal),
    // A blocked CID is never fetched.
    enabled: cid !== null && blocked !== undefined && !blocked.has(cid.text),
    // The CID fixes the bytes; a block list change is a new list read.
    staleTime: Infinity,
  });
  const read =
    cid !== null && blocked?.has(cid.text)
      ? { kind: "blocked" as const }
      : image.data;
  const src = useObjectUrl(read?.kind === "shown" ? read.blob : null);
  if (read?.kind === "blocked") {
    return read;
  }
  return src === null ? null : { kind: "shown", src };
}

/**
 * The picture, banner and About an identity's profile document gives, for
 * the header. Each is null until the document is read, and wherever the
 * document doesn't give it (or the chain names no document), so the
 * header shows 6529.io's own value: nothing goes blank.
 *
 * The server draws the header with 6529.io's values; the document's are
 * used once the browser has hydrated it, as the other chain reads are.
 */
export function useIdentityContent(profile: ApiIdentity): {
  readonly about: string | null;
  readonly bannerColors: IdentityContent["bannerColors"];
  readonly picture: ContentImageView;
  readonly bannerImage: ContentImageView;
} {
  const ready = useHasHydrated();
  const identity = useChainIdentityOf(profile);
  const chainIdentity: ChainIdentityRead | null = ready
    ? (identity.data ?? null)
    : null;
  const profileRecord = chainIdentity?.profile ?? null;
  const content = useQuery({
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
  const doc = content.data ?? null;
  const needsImages =
    doc !== null && (doc.picture !== null || doc.bannerImage !== null);
  const blocked = useQuery({
    queryKey: [...KEY, "blocked"],
    queryFn: ({ signal }) => readBlockedCids(signal),
    enabled: needsImages,
    staleTime: BLOCK_LIST_STALE_MS,
  });
  const picture = useContentImage(doc?.picture ?? null, blocked.data);
  const bannerImage = useContentImage(doc?.bannerImage ?? null, blocked.data);
  return {
    about: doc?.about ?? null,
    bannerColors: doc?.bannerColors ?? null,
    picture,
    bannerImage,
  };
}

/** The banner the identity's profile document gives, where it gives one. */
export interface BannerContent {
  readonly colors: IdentityContent["bannerColors"];
  readonly image: ContentImageView;
}

/** The header's picture, banner and About: the document's, else 6529.io's. */
export interface HeaderContent {
  readonly banner1Color: string;
  readonly banner2Color: string;
  /** Null where the document gives no banner, so 6529.io's is drawn. */
  readonly banner: BannerContent | null;
  /** Null where the document gives no About, so 6529.io's is shown. */
  readonly about: string | null;
  /** Null where the document names no picture, so 6529.io's is shown. */
  readonly picture: ContentImageView;
}

export function useHeaderContent(
  profile: ApiIdentity,
  defaultBanner1: string,
  defaultBanner2: string
): HeaderContent {
  const content = useIdentityContent(profile);
  const [banner1Color, banner2Color] = content.bannerColors ?? [
    getBannerColorValue(profile.banner1) ?? defaultBanner1,
    getBannerColorValue(profile.banner2) ?? defaultBanner2,
  ];
  const banner =
    content.bannerColors === null && content.bannerImage === null
      ? null
      : { colors: content.bannerColors, image: content.bannerImage };
  return {
    banner1Color,
    banner2Color,
    banner,
    about: content.about,
    picture: content.picture,
  };
}
