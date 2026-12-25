import { mainnet } from "viem/chains";
import { MEMES_CONTRACT } from "@/constants/constants";
import {
  getDimensionsFromMetadata,
  getFileTypeFromMetadata,
} from "@/helpers/nft.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { LatestMeme } from "@/services/api/memes-latest";
import LatestDropAllowlistStatus from "./LatestDropAllowlistStatus";
import LatestDropNextMintSubscribe from "./LatestDropNextMintSubscribe";
import NowMintingCountdown from "./NowMintingCountdown";
import NowMintingDetailsAccordion from "./NowMintingDetailsAccordion";
import NowMintingHeader from "./NowMintingHeader";
import NowMintingStatsGrid from "./NowMintingStatsGrid";

interface NowMintingDetailsProps {
  readonly nft: LatestMeme;
}

export default function NowMintingDetails({ nft }: NowMintingDetailsProps) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-gap-8 lg:tw-gap-10">
      <NowMintingHeader
        cardNumber={nft.id}
        title={nft.name ?? ""}
        artistHandle={nft.artist_seize_handle ?? ""}
        artistName={nft.artist}
      />
      <div className="tw-flex tw-flex-col tw-gap-4">
        <NowMintingStatsGrid nftId={nft.id} floorPrice={nft.floor_price} />
        <NowMintingDetailsAccordion
          nftId={nft.id}
          mintDate={nft.mint_date ?? undefined}
          fileType={getFileTypeFromMetadata(nft.metadata)}
          dimensions={getDimensionsFromMetadata(nft.metadata, locale)}
          collection={nft.collection}
          season={nft.season}
        />
      </div>
      <div className="tw-flex tw-flex-col tw-gap-4 empty:tw-hidden">
        <LatestDropAllowlistStatus tokenId={nft.id} />
      </div>
      <div className="tw-flex tw-flex-col tw-gap-4">
        <LatestDropNextMintSubscribe tokenId={nft.id} statusSource="none" />
        <NowMintingCountdown
          variant="home"
          nftId={nft.id}
          contract={MEMES_CONTRACT}
          chainId={mainnet.id}
        />
      </div>
    </div>
  );
}
