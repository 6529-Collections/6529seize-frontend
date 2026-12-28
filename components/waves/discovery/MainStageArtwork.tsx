"use client";

import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { SCALABLE_IMAGE_PREFIXES } from "@/helpers/image-resize-cdn";
import { getDropPreviewImageUrl } from "@/helpers/waves/drop.helpers";
import { useNextMintDrop } from "@/hooks/useNextMintDrop";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import type { SidebarWave } from "@/types/waves.types";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useState, useId, type ReactNode } from "react";

type ArtworkProps = {
  readonly wave: Pick<SidebarWave, "id" | "picture">;
  readonly fallback: ReactNode;
  readonly cacheOnly?: boolean;
};

export function MainStageArtwork({
  wave,
  fallback,
  cacheOnly = false,
}: ArtworkProps) {
  const { seizeSettings, isLoaded, loadError } = useSeizeSettings();
  if (!isLoaded && !loadError) return null;
  if (wave.id !== seizeSettings.memes_wave_id) return fallback;
  const cover =
    cacheOnly && wave.picture ? (
      <div className="tw-absolute tw-inset-0 tw-bg-black [&>img]:tw-object-contain [&>img]:tw-pb-12 [&>img]:tw-pt-4">
        {fallback}
      </div>
    ) : (
      fallback
    );
  return <NextMintArtwork wave={wave} fallback={cover} cacheOnly={cacheOnly} />;
}

// A disabled query observes the winner already loaded by Coming up on Home.
export function useMainStageWinner(id: string, cacheOnly = false) {
  const { nextMint, nextMintTitle, waveId, isError, isLoading } =
    useNextMintDrop({ enabled: !cacheOnly });
  const locale = useBrowserLocale();
  if (waveId && id !== waveId) return null;
  if (isLoading) return undefined;
  if (isError || !waveId || !nextMint) return null;
  const media = nextMint.parts[0]?.media[0];
  const url = media?.mime_type.startsWith("image/")
    ? media.url
    : getDropPreviewImageUrl(nextMint.metadata);
  if (!url || !SCALABLE_IMAGE_PREFIXES.some((prefix) => url.startsWith(prefix)))
    return null;
  return {
    src: getScaledImageUri(url, ImageScale.AUTOx600),
    title: nextMintTitle?.trim()
      ? nextMintTitle
      : t(locale, "home.nextMint.untitled"),
    artist: nextMint.author.handle ?? t(locale, "home.nextMint.anonymous"),
  };
}

type Winner = NonNullable<ReturnType<typeof useMainStageWinner>>;

function NextMintArtwork({ wave, fallback, cacheOnly }: ArtworkProps) {
  const winner = useMainStageWinner(wave.id, cacheOnly);
  if (winner === undefined && !cacheOnly) return null;
  if (!winner) return fallback;
  return (
    <WinnerImage
      key={winner.src}
      winner={winner}
      sizes={
        cacheOnly
          ? "(min-width: 1280px) 380px, (min-width: 768px) 50vw, 100vw"
          : "100vw"
      }
      cover={wave.picture}
      fallback={fallback}
    />
  );
}

function WinnerImage({
  winner,
  sizes,
  cover,
  fallback,
}: {
  readonly winner: Winner;
  readonly sizes: string;
  readonly cover: string | null;
  readonly fallback: ReactNode;
}) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading"
  );
  if (status === "failed") return fallback;
  return (
    <>
      <Image
        src={winner.src}
        loading="eager"
        fill
        alt=""
        sizes={sizes}
        className="tw-object-cover"
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("failed")}
      />
      {status === "ready" && <MainStageCredit winner={winner} cover={cover} />}
    </>
  );
}

export function MainStageCredit({
  winner,
  cover,
  home = false,
}: {
  readonly winner: Winner;
  readonly cover: string | null;
  readonly home?: boolean;
}) {
  const { src, title, artist } = winner;
  const locale = useBrowserLocale();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      {cover && (
        <span
          className={`tw-pointer-events-none tw-absolute tw-overflow-hidden tw-rounded-lg tw-bg-iron-950 tw-ring-1 tw-ring-white/15 ${home ? "tw-left-2 tw-top-2 tw-size-7 md:tw-left-3 md:tw-top-3 md:tw-size-10" : "tw-left-3 tw-top-3 tw-size-10"}`}
        >
          <Image
            src={getScaledImageUri(cover, ImageScale.AUTOx450)}
            alt=""
            fill
            sizes="40px"
            className="tw-object-cover"
          />
        </span>
      )}
      <button
        type="button"
        className={`tw-absolute ${home ? "tw-bottom-0 tw-left-0 md:tw-bottom-auto md:tw-left-auto md:tw-right-1 md:tw-top-1" : "tw-right-1 tw-top-1"} tw-z-10 tw-grid tw-size-11 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-white focus-visible:tw-ring-4 focus-visible:tw-ring-black`}
        aria-label={t(locale, "drop.additionalInfo.openPreviewImage")}
        aria-describedby={titleId}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        <span id={titleId} className="tw-sr-only">
          {title}
        </span>
        <InformationCircleIcon
          aria-hidden="true"
          className="tw-size-7 tw-rounded-full tw-bg-black/70 tw-p-1 tw-text-white"
        />
      </button>
      <MobileWrapperDialog
        isOpen={open}
        onClose={() => setOpen(false)}
        title={title}
        focusTitleOnOpen
      >
        <div className="tw-px-4 tw-pb-4">
          <p className="tw-mb-3 tw-break-words tw-text-sm tw-text-iron-300">
            {artist}
          </p>
          <div className="tw-relative tw-h-[50dvh] tw-overflow-hidden tw-rounded-xl tw-bg-black">
            <Image
              src={src}
              alt={title}
              fill
              sizes="100vw"
              className="tw-object-contain"
            />
          </div>
        </div>
      </MobileWrapperDialog>
    </>
  );
}
