import { publicEnv } from "@/config/env";
import {
  parseDecentralizedMediaRef,
  to6529ResolverUrl,
} from "./decentralized-media";

/**
 * A stored picture address (a profile picture, a banner) as an https URL,
 * or null when it doesn't give one.
 *
 * IPFS, IPNS and Arweave addresses (`ipfs://…`, `ipns://…`, `ar://…`, a bare
 * CID, or a known gateway URL) become the media resolver's https URL. Other
 * https URLs come back trimmed. Anything else gives null: empty values, other
 * schemes, addresses that do not parse, and also inline `data:` pictures and
 * paths on this site, which a server can't fetch (a page can show those:
 * toDisplayImageUrl keeps them).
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
