import { canonicalizeGatewayHostname } from "@/lib/media/decentralized-media";
import { isArtBlocksHost, museumMediaUrl } from "@/lib/museum/catalogue/media";
import { pinataIpfsTarget } from "@/lib/museum/catalogue/retainedHtml";
import type { CatalogueWork } from "@/lib/museum/catalogue/types";

/**
 * The address of a live generator or an HTML work when the Museum can show
 * it in a sandboxed frame: https on Art Blocks or on an Arweave or IPFS
 * gateway, the hosts the CSP allows in `frame-src`.
 */
export function liveFrameUrl(url: string | null): string | null {
  return url === null ? null : museumMediaUrl(url);
}

/**
 * What a card frames for a work with no still: its live generator, or the
 * HTML work it plays when that is a frameable generator page (an Art Blocks
 * token's source is its generator). A work read from the Museum's retained
 * copies (a dead Pinata address) is played only on its own page.
 */
export function cardLiveUrl(
  work: Pick<CatalogueWork, "liveView" | "playable">
): string | null {
  const live = liveFrameUrl(work.liveView);
  if (live !== null) return live;
  const { playable } = work;
  if (playable?.kind !== "html" || pinataIpfsTarget(playable.src) !== null) {
    return null;
  }
  return liveFrameUrl(playable.src);
}

/** Whether an address is a generator page (Art Blocks), not a document. */
export function isGeneratorPage(url: string): boolean {
  try {
    return isArtBlocksHost(canonicalizeGatewayHostname(new URL(url).hostname));
  } catch {
    return false;
  }
}
