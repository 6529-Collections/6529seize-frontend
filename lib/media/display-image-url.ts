import { toLoadableImageUrl } from "./loadable-image-url";

const INLINE_IMAGE = /^data:image\//i;
// A path on this site: one leading slash, not "//host" or "/\host".
const SITE_PATH = /^\/(?![/\\])/;

/**
 * A stored picture address as an image's `src` on a page, or null when
 * there is none to show. What toLoadableImageUrl gives, plus inline
 * `data:image/` pictures and paths on this site, which the page loads but a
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
  if (INLINE_IMAGE.test(trimmed) || SITE_PATH.test(trimmed)) {
    return trimmed;
  }
  return toLoadableImageUrl(trimmed, resolverEndpoint);
}
