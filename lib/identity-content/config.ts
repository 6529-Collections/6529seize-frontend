/**
 * Where 6529.io reads the pictures and banners an identity's profile
 * document names, and which it never shows. Each setting is one constant.
 */

/**
 * 6529's identity content service on the 6529.io API
 * (`{API_ENDPOINT}/api/identity-content`). `GET {base}/{cid}?format=raw`
 * answers with an image's exact bytes only when 6529 has screened it or has
 * pinned it for a chain document, and 451 when the CID is on 6529's block
 * list. 6529.io reads document images from it alone, so screening and the
 * block list are one gate. Null: no document image is read, and the page
 * keeps 6529.io's own picture and banner.
 */
export const IDENTITY_IMAGE_BASE: string | null = null;

/**
 * CIDs 6529.io never shows, in the text form a document writes
 * (`bafkrei…`), built into the site. 6529's block list adds to it once it is
 * served (`IDENTITY_BLOCK_LIST_URL`).
 */
export const BUILT_IN_BLOCKED_CIDS: ReadonlySet<string> = new Set<string>([]);

/**
 * 6529's block list, `{API_ENDPOINT}/api/identity-content/blocks`
 * (`{"cids": ["bafkrei…", …]}`); null until 6529 serves it. While it is set
 * and can't be read, no document image is shown.
 */
export const IDENTITY_BLOCK_LIST_URL: string | null = null;
