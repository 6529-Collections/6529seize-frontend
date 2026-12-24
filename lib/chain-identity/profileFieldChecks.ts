import { parseContentCid } from "@/lib/identity-content/contentCid";
import {
  getMediaOrigin,
  PROD_MEDIA_ORIGIN,
} from "@/lib/media/first-party-media";
import { PROFILE_DOC_KEYS } from "./profileDoc";

/**
 * The checks 6529.io's identity mirror applies to a profile document's
 * website, picture and banners. The mirror leaves out a value that fails,
 * so a save would pay a fee for something 6529.io never shows. Whatever
 * writes these fields checks them here before anyone signs.
 *
 * Keep in step with 6529seize-backend: `isHttpWebsite` and
 * `isSafeProfileBannerValue` (profile-write.schemas.ts), `isMediaHostUrl`
 * and `isAllowlistedProfilePictureUrl` (profile-picture-url.ts).
 */

const URI_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Joi's `uri({ scheme: ["http", "https"] })`, which the backend uses: ASCII
 * only, exactly two slashes, then a host. `new URL` checks what is inside
 * an IPv6 host's brackets.
 */
const HTTP_URI = (() => {
  const plain = String.raw`\w\-.~%!$&'()*+,;=`;
  const segment = `[${plain}:@]*`;
  const host = String.raw`(?:\[[\da-fA-F:.]+\]|[${plain}]{1,255})`;
  const authority = String.raw`(?:[${plain}:]*@)?${host}(?::\d*)?`;
  const suffix = `[${plain}:@/?]*`;
  return new RegExp(
    String.raw`^https?://${authority}(?:/${segment})*(?:\?${suffix})?(?:#${suffix})?$`
  );
})();

/**
 * An http or https link with a host, its scheme in any case. Stricter than
 * the backend in one way: a link carrying a username or password is
 * refused, as this editor always has.
 */
export function isProfileWebsite(value: string): boolean {
  const lowered = value.replace(URI_SCHEME, (scheme) => scheme.toLowerCase());
  if (!HTTP_URI.test(lowered)) return false;
  try {
    const url = new URL(value);
    return url.hostname !== "" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/**
 * A URL on this build's media host or the prod one, written exactly: no
 * userinfo, port or whitespace, and a path that isn't empty.
 */
export function isMediaHostUrl(value: string): boolean {
  if (/\s/.test(value)) return false;
  return [getMediaOrigin(), PROD_MEDIA_ORIGIN].some((origin) => {
    const prefix = `${origin}/`;
    return value.startsWith(prefix) && value.length > prefix.length;
  });
}

/**
 * A URL on the media host, any ipfs:// link, or the bare CID this editor
 * stores for an uploaded picture (the mirror reads it as ipfs://).
 */
export function isProfilePicture(value: string): boolean {
  return (
    isMediaHostUrl(value) ||
    /^ipfs:\/\/.+$/.test(value) ||
    parseContentCid(value) !== null
  );
}

const CSS_HEX_COLOR = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

/** A CSS hex colour, or a URL on the media host. */
export function isProfileBanner(value: string): boolean {
  return CSS_HEX_COLOR.test(value) || isMediaHostUrl(value);
}

/**
 * `banner1` also takes the bare CID this editor stores for an uploaded
 * banner. Profile pages read it from the document itself
 * (`contentOfDoc`), though the mirror doesn't take that form.
 */
const CHECKS = {
  [PROFILE_DOC_KEYS.website]: isProfileWebsite,
  [PROFILE_DOC_KEYS.avatar]: isProfilePicture,
  [PROFILE_DOC_KEYS.banner1]: (value: string) =>
    isProfileBanner(value) || parseContentCid(value) !== null,
  [PROFILE_DOC_KEYS.banner2]: isProfileBanner,
};

/**
 * The fields of `next` that would not be shown. Only a field that differs
 * from the current document is checked: one carried over as it was never
 * holds up a save. An empty field removes the value and is always fine.
 */
export function profileFieldProblems(
  current: ReadonlyMap<string, string> | null,
  next: ReadonlyMap<string, string>
): ReadonlySet<string> {
  const problems = new Set<string>();
  for (const [key, accepts] of Object.entries(CHECKS)) {
    const value = next.get(key) ?? "";
    if (value !== "" && value !== current?.get(key) && !accepts(value)) {
      problems.add(key);
    }
  }
  return problems;
}
