import { browserMedia } from "@/components/nft-image/utils/browser-media";
import type { BaseNFT, NFTLite } from "@/entities/INFT";

export function getResolvedImageSrc(
  nft: BaseNFT | NFTLite | undefined
): string | undefined {
  if (!nft) {
    return undefined;
  }

  const metadata =
    "metadata" in nft &&
    nft.metadata !== null &&
    typeof nft.metadata === "object"
      ? (nft.metadata as {
          readonly image?: unknown;
        })
      : undefined;

  const candidates = [metadata?.image, nft.image];

  for (const candidate of candidates) {
    const resolved = browserMedia(candidate);
    if (resolved) {
      return resolved;
    }
  }

  return undefined;
}
