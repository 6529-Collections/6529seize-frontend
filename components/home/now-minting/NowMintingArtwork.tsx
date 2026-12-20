"use client";

import InteractiveMediaLoadGate from "@/components/drops/media/InteractiveMediaLoadGate";
import { useMemo, useState, useSyncExternalStore } from "react";
import NFTImage from "@/components/nft-image/NFTImage";
import { getMediaType } from "@/components/nft-image/utils/media-type";
import { toMemeArtwork } from "@/components/the-memes/memeArtwork";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/latest-drop";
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
  if (desktop && isHtml) {
    return <DesktopArtwork key={nft.id} nft={mediaNft} />;
  }

  const shouldGate = isHtml && hasTouchScreen;
  return (
    <BrowserArtwork
      key={`${nft.id}:${shouldGate ? "touch" : "auto"}`}
      mediaNft={mediaNft}
      shouldGate={shouldGate}
      hasMounted={hasMounted}
      isHtml={isHtml}
    />
  );
}

function BrowserArtwork({
  mediaNft,
  shouldGate,
  hasMounted,
  isHtml,
}: {
  readonly mediaNft: ReturnType<typeof toMemeArtwork>;
  readonly shouldGate: boolean;
  readonly hasMounted: boolean;
  readonly isHtml: boolean;
}) {
  const uiLocale = useBrowserLocale();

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
          ariaLabel={t(uiLocale, "latestDrop.loadInteractiveArtwork")}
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

function DesktopArtwork({
  nft,
}: {
  readonly nft: ReturnType<typeof toMemeArtwork>;
}) {
  const locale = useBrowserLocale();
  const [playing, setPlaying] = useState(false);

  return (
    <div className="tw-relative tw-w-full">
      <button
        type="button"
        onClick={() => setPlaying((current) => !current)}
        className="tw-absolute tw-bottom-3 tw-right-3 tw-z-10 tw-inline-flex tw-min-h-11 tw-max-w-[calc(100%-1.5rem)] tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-white/30 tw-bg-iron-950 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-white tw-shadow-lg hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-white"
      >
        <svg
          aria-hidden="true"
          className="tw-size-4 tw-shrink-0 tw-fill-current"
          viewBox="0 0 16 16"
        >
          <path d={playing ? "M2 2h12v12H2z" : "M3 1l12 7-12 7z"} />
        </svg>
        {playing
          ? t(locale, "desktop.home.stopArtwork")
          : t(locale, "desktop.home.playArtwork")}
      </button>
      <NFTImage
        nft={nft}
        animation={playing}
        height={650}
        transparentBG
        showBalance={false}
      />
    </div>
  );
}
