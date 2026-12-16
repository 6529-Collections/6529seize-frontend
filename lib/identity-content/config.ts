import { apiUrl } from "@/services/api/api-endpoints";

// DN32 holds network image reads and uploads until the owner releases them.
// This gate is independent of backend readiness and all text operations.
export function networkImagesAllowed(): boolean {
  return false;
}

/**
 * Where 6529.io reads the pictures and banners an identity's profile
 * document names, and which it never shows. Each setting is one constant.
 * Document images show only when both URLs are set.
 */

/**
 * 6529's identity content service on the 6529.io API
 * (`{API_ENDPOINT}/api/identity-content`). `GET {base}/{cid}?format=raw`
 * answers with an image's exact bytes only when 6529 has screened it or has
 * pinned it for a chain document, and 451 when the CID is on 6529's block
 * list. Null: no document image is read, and the page keeps 6529.io's own
 * picture and banner.
 */
export const IDENTITY_IMAGE_BASE: string | null = networkImagesAllowed()
  ? apiUrl("/api/identity-content")
  : null;

/**
 * 6529's block list, an IPIP-383 `.deny` file, the one nodes read. Null
 * until 6529 serves it, and no document image is read without it. While it
 * is set and can't be read, no document image is shown.
 */
export const IDENTITY_BLOCK_LIST_URL: string | null = networkImagesAllowed()
  ? apiUrl("/api/identity-content/blocked.deny")
  : null;

/**
 * CIDs 6529.io never shows, built into the site, in any form a `.deny`
 * file takes (`bafkrei…`, `bafybei…`, `Qm…`). They block by digest, with
 * 6529's list.
 */
export const BUILT_IN_BLOCKED_CIDS: readonly string[] = [];
