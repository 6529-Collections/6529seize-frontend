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

// Check the original ASCII spelling before URL normalizes it. Empty credentials
// are accepted by URL. A nonempty username or password is never allowed.
const HTTP_PARTS = /^https?:\/\/([^/?#]+)(.*)$/i;
const HTTP_HOST = /^(?:@|:@)?(?:\[[\da-f:.]+\]|[\w\-.~%!$&'()*+,;=]{1,255})$/i;
const HTTP_COMPONENT = /^[\w\-.~%!$&'()*+,;=:@/?]*$/;

function hasWebsiteSyntax(value: string): boolean {
  const match = HTTP_PARTS.exec(value);
  if (!match) return false;
  const authority = match[1] ?? "";
  const host = authority.replace(/:\d*$/, "");
  if (!HTTP_HOST.test(host)) return false;

  // Slashes and question marks are valid in the query and fragment alike.
  const parts = (match[2] ?? "").split("#");
  return parts.length <= 2 && parts.every((part) => HTTP_COMPONENT.test(part));
}

/**
 * An http or https link with a host, its scheme in any case. Stricter than
 * the backend in one way: a link carrying a username or password is
 * refused, as this editor always has.
 */
export function isProfileWebsite(value: string): boolean {
  if (!hasWebsiteSyntax(value)) return false;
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
