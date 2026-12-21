import type { BaseNFT } from "@/entities/INFT";
import ArtworkShareButton from "./ArtworkShareButton";

export default function NftArtworkShareButton({
  nft,
  kind,
}: {
  readonly nft: BaseNFT;
  readonly kind: "memes" | "gradient";
}) {
  return (
    <ArtworkShareButton
      artwork={{
        kind,
        tokenId: nft.id,
        title: nft.name,
        artist: nft.artist,
        collection: kind === "memes" ? "The Memes" : "6529 Gradient",
      }}
    />
  );
}
