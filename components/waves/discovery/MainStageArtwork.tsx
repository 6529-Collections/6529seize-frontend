"use client";

import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { SCALABLE_IMAGE_PREFIXES } from "@/helpers/image-resize-cdn";
import { getDropPreviewImageUrl } from "@/helpers/waves/drop.helpers";
import { useNextMintDrop } from "@/hooks/useNextMintDrop";
import type { ApiDropV2View } from "@/services/api/drop-v2-view.types";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import type { SidebarWave } from "@/types/waves.types";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useEffect, useState, useId, type ReactNode } from "react";
import {
  readMainStagePreview,
  saveMainStagePreview,
  type MainStagePreview,
} from "./mainStagePreview";

type ArtworkProps = {
  readonly wave: Pick<
    SidebarWave,
    "id" | "picture" | "isPrivate" | "isDirectMessage"
  >;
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
  return (
    <NextMintArtwork
      key={wave.id}
      wave={wave}
      fallback={cover}
      cacheOnly={cacheOnly}
    />
  );
}

function getWinnerSrc(nextMint: ApiDropV2View | null) {
  if (!nextMint) return null;
  const media = nextMint.parts[0]?.media[0];
  const url = media?.mime_type.startsWith("image/")
    ? media.url
    : getDropPreviewImageUrl(nextMint.metadata);
  if (!url || !SCALABLE_IMAGE_PREFIXES.some((prefix) => url.startsWith(prefix)))
    return null;
  return getScaledImageUri(url, ImageScale.AUTOx600);
}

function NextMintArtwork({ wave, fallback, cacheOnly }: ArtworkProps) {
  const {
    nextMint,
    nextMintTitle,
    waveId,
    isError,
    isLoading,
    hasLoadedDecisions,
    nextDecisionTime,
  } = useNextMintDrop({ enabled: !cacheOnly });
  const isPublic = wave.isPrivate === false && wave.isDirectMessage === false;
  const canRestore = cacheOnly && isPublic && !hasLoadedDecisions && !nextMint;
  const [saved] = useState(() =>
    canRestore ? readMainStagePreview(wave.id) : null
  );
  const src = getWinnerSrc(nextMint);
  const unavailable =
    isError || waveId !== wave.id || (hasLoadedDecisions && !src);
  useEffect(() => {
    if (unavailable || !isPublic) saveMainStagePreview(null);
  }, [unavailable, isPublic]);

  if (isLoading) return null;
  if (unavailable) return fallback;
  let preview = canRestore ? saved : null;
  if (src && nextMint) {
    preview = {
      src,
      title: nextMintTitle,
      artist: nextMint.author.handle ?? null,
    };
  }
  if (!preview) return fallback;
  return (
    <WinnerImage
      key={preview.src}
      preview={preview}
      publicWaveId={src && isPublic ? wave.id : null}
      nextDecisionTime={nextDecisionTime}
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
  preview,
  publicWaveId,
  nextDecisionTime,
  sizes,
  cover,
  fallback,
}: {
  readonly preview: MainStagePreview;
  readonly publicWaveId: string | null;
  readonly nextDecisionTime: number | null;
  readonly sizes: string;
  readonly cover: string | null;
  readonly fallback: ReactNode;
}) {
  const locale = useBrowserLocale();
  const { src, title: rawTitle, artist: handle } = preview;
  const title = rawTitle?.trim()
    ? rawTitle
    : t(locale, "home.nextMint.untitled");
  const artist = handle ?? t(locale, "home.nextMint.anonymous");
  const titleId = useId();
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading"
  );
  const [open, setOpen] = useState(false);
  if (status === "failed") return fallback;
  return (
    <>
      <Image
        src={src}
        loading="eager"
        fill
        alt=""
        sizes={sizes}
        className="tw-object-cover"
        onLoad={() => {
          if (publicWaveId) {
            saveMainStagePreview({
              ...preview,
              wave: publicWaveId,
              nextDecisionTime,
            });
          }
          setStatus("ready");
        }}
        onError={() => {
          saveMainStagePreview(null);
          setStatus("failed");
        }}
      />
      {status === "ready" && (
        <>
          {cover && (
            <span className="tw-absolute tw-left-3 tw-top-3 tw-size-10 tw-overflow-hidden tw-rounded-lg tw-bg-iron-950 tw-ring-1 tw-ring-white/15">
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
            className="tw-absolute tw-right-1 tw-top-1 tw-z-10 tw-grid tw-size-11 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-white focus-visible:tw-ring-4 focus-visible:tw-ring-black"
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
      )}
    </>
  );
}
