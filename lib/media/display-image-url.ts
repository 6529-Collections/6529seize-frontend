import { toLoadableImageUrl } from "./loadable-image-url";

const INLINE_IMAGE = /^data:image\//i;
const INLINE_SCHEME_LENGTH = "data:".length;
// A path on this site: one leading slash, not "//host" or "/\host", and no
// tab, CR, LF (browsers drop them, so "/\t/host" reads as "//host") or query
// (the image optimizer refuses a local source with one).
const SITE_PATH = /^\/(?![/\\])[^\t\r\n?]*$/;

/**
 * A stored picture address as an image's `src` on a page, or null when
 * there is none to show. What toLoadableImageUrl gives, plus inline
 * `data:image/` pictures (with the scheme in lower case, as the image
 * optimizer expects) and paths on this site, which the page loads but a
 * server fetching for a share image can't.
 */
export function toDisplayImageUrl(
  value: string | null | undefined,
  resolverEndpoint?: string
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  if (INLINE_IMAGE.test(trimmed)) {
    return `data:${trimmed.slice(INLINE_SCHEME_LENGTH)}`;
  }
  if (SITE_PATH.test(trimmed)) {
    return trimmed;
  }
  return toLoadableImageUrl(trimmed, resolverEndpoint);
}
