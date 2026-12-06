import { publicEnv } from "@/config/env";
import { normalizeDecentralizedMediaUrl } from "./decentralized-media";

/**
 * A stored picture address (a profile picture, a banner) as a URL an image
 * can load, or null when there is nothing a browser can load.
 *
 * IPFS, IPNS and Arweave addresses (`ipfs://…`, `ipns://…`, `ar://…`, a bare
 * CID, or a known gateway URL) become the media resolver's https URL. Other
 * https URLs come back trimmed. Empty values, other schemes and addresses that
 * do not parse give null, so the caller shows its placeholder instead.
 */
export function toLoadableImageUrl(
  value: string | null | undefined,
  resolverEndpoint: string | undefined = publicEnv.MEDIA_RESOLVER_ENDPOINT
): string | null {
  const url = normalizeDecentralizedMediaUrl(value, resolverEndpoint);
  if (url === undefined) {
    return null;
  }
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
