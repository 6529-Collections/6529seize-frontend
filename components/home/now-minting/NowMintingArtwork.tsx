"use client";

import InteractiveMediaLoadGate from "@/components/drops/media/InteractiveMediaLoadGate";
import { useMemo, useState, useSyncExternalStore } from "react";
import NFTImage from "@/components/nft-image/NFTImage";
import { getMediaType } from "@/components/nft-image/utils/media-type";
import { toMemeArtwork } from "@/components/the-memes/memeArtwork";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { isDesktopApp } from "@/helpers/desktop-shell";
import type { LatestMeme } from "@/services/api/memes-latest";

interface NowMintingArtworkProps {
  readonly nft: LatestMeme;
}

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export default function NowMintingArtwork({ nft }: NowMintingArtworkProps) {
  return <Artwork key={nft.id} nft={nft} />;
}

function Artwork({ nft }: NowMintingArtworkProps) {
  const { hasTouchScreen } = useDeviceInfo();
  const mediaNft = useMemo(() => toMemeArtwork(nft), [nft]);
  const isHtml = useMemo(
    () => getMediaType(mediaNft, true) === "html",
    [mediaNft]
  );
  const hasMounted = useSyncExternalStore(
    subscribe,
    clientSnapshot,
    serverSnapshot
  );
  const desktop = hasMounted && isDesktopApp();
  const shouldGate = isHtml && (hasTouchScreen || desktop);
  const [interactiveEnabled, setInteractiveEnabled] = useState(false);

  let shouldAnimate = true;
  if (isHtml) {
    shouldAnimate = hasMounted && (interactiveEnabled || !shouldGate);
  }

  return (
    <div className="tw-flex tw-w-full tw-items-start tw-justify-center">
      {shouldGate && !interactiveEnabled ? (
        <InteractiveMediaLoadGate
          onLoad={() => setInteractiveEnabled(true)}
          ariaLabel={desktop ? "Play artwork" : "Load interactive artwork"}
          buttonLabel={desktop ? "Play artwork" : undefined}
          className="tw-w-full"
        >
          <NFTImage
            nft={mediaNft}
            animation={shouldAnimate}
            height={650}
            transparentBG
            showBalance={false}
          />
        </InteractiveMediaLoadGate>
      ) : (
        <div className="tw-relative tw-w-full">
          <NFTImage
            nft={mediaNft}
            animation={shouldAnimate}
            height={650}
            transparentBG
            showBalance={false}
          />
        </div>
      )}
    </div>
  );
}
