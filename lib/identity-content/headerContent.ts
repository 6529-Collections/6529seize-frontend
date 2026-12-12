import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  getBannerColorValue,
  getBannerImageUrl,
} from "@/helpers/profile-banner.helpers";
import type { IdentityContent } from "./profileContent";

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

/** The identity's profile document as read: its content and its images. */
export interface DocumentRead {
  readonly content: IdentityContent | null;
  readonly picture: ContentImageView;
  readonly bannerImage: ContentImageView;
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

/**
 * The banner a copy of the header drawn on the server shows: 6529.io's,
 * the default colours, or the document's colours. Those are null where
 * the document names only a banner image, which such a copy doesn't draw.
 */
export type DrawnBanner =
  | { readonly kind: "site" }
  | { readonly kind: "default" }
  | {
      readonly kind: "document";
      readonly colors: IdentityContent["bannerColors"];
    };

/**
 * What a copy of the header drawn on the server shows, such as the link
 * card. It draws no image from the document, so where the header's
 * picture would come from the document, the copy shows no picture.
 */
export interface DrawnContent {
  /** The About shown, or null for none. */
  readonly about: string | null;
  /** Whether the picture shown is 6529.io's. */
  readonly sitePicture: boolean;
  readonly banner: DrawnBanner;
}

const NOT_DRAWN: ContentImageView = { kind: "none" };

/**
 * The header's choices for an identity, as a copy that draws no document
 * image shows them. `siteAbout` is 6529.io's About, or null for none.
 *
 * Where the document names its own picture or banner image, the page
 * keeps showing 6529.io's until it has read that image. This copy reads
 * no document image, so it shows no picture there, and a banner given
 * only as an image is the plain background. 6529.io's image there is one
 * the document replaces, so this copy leaves it out.
 */
export function drawnContentOf(
  profile: ApiIdentity,
  siteAbout: string | null,
  content: IdentityContent | null
): DrawnContent {
  const site: SiteValues = {
    defaultBanner1: "",
    defaultBanner2: "",
    hasAbout: siteAbout !== null,
    website: null,
  };
  const header = headerContentOf(profile, site, {
    content,
    // Only a picture the document names is one this copy doesn't draw.
    picture: content?.picture ? NOT_DRAWN : null,
    bannerImage: NOT_DRAWN,
  });
  let banner: DrawnBanner = { kind: "site" };
  if (header.banner?.image === null) {
    banner = { kind: "default" };
  } else if (header.banner) {
    banner = { kind: "document", colors: header.banner.colors };
  }
  return {
    about: header.about ?? (header.showAbout ? siteAbout : null),
    sitePicture: header.picture === null,
    banner,
  };
}
