import { publicEnv } from "@/config/env";
import {
  parseDecentralizedMediaRef,
  to6529ResolverUrl,
} from "./decentralized-media";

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
  resolverEndpoint?: string
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  const ref = parseDecentralizedMediaRef(trimmed);
  const url = ref
    ? to6529ResolverUrl(
        ref,
        resolverEndpoint ?? publicEnv.MEDIA_RESOLVER_ENDPOINT
      )
    : trimmed;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
