import NFTImage from "@/components/nft-image/NFTImage";
import { getMediaType } from "@/components/nft-image/utils/media-type";
import { toMemeArtwork } from "@/components/the-memes/memeArtwork";
import type { LatestMeme } from "@/services/api/memes-latest";
import HomeArtworkFrame from "./HomeArtworkFrame";
import NowMintingArtwork from "./NowMintingArtwork";

export default function HomeNftArtwork({ nft }: { readonly nft: LatestMeme }) {
  const mediaNft = toMemeArtwork(nft);
  const mediaType = getMediaType(mediaNft, true);
  if (mediaType !== "video" && mediaType !== "image") {
    return <NowMintingArtwork nft={nft} />;
  }
  return (
    <HomeArtworkFrame fitImageToDetails={mediaType === "image"}>
      <NFTImage
        nft={mediaNft}
        animation
        height={650}
        transparentBG
        showBalance={false}
        artworkLayout
      />
    </HomeArtworkFrame>
  );
}
