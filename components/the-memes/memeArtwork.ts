import type { NFTTokenMetadata } from "@/entities/INFT";
import type { ApiMemesExtendedData } from "@/generated/models/ApiMemesExtendedData";
import type { LatestMeme } from "@/services/api/memes-latest";

export function toMemeArtwork(nft: ApiMemesExtendedData | LatestMeme) {
  const metadata = nft.metadata as NFTTokenMetadata | null | undefined;
  return {
    ...nft,
    uri: nft.uri ?? "",
    image: nft.image ?? "",
    animation: nft.animation ?? "",
    compressed_animation: nft.compressed_animation ?? undefined,
    artist_seize_handle: nft.artist_seize_handle ?? "",
    mint_date: nft.mint_date ?? undefined,
    metadata: metadata ?? undefined,
  };
}
