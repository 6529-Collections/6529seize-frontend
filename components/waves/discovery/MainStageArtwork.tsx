"use client";

import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { SCALABLE_IMAGE_PREFIXES } from "@/helpers/image-resize-cdn";
import { getDropPreviewImageUrl } from "@/helpers/waves/drop.helpers";
import { useLatestTimeBoundary } from "@/hooks/useLatestTimeBoundary";
import { useNextMintDrop } from "@/hooks/useNextMintDrop";
import type { ApiDropV2View } from "@/services/api/drop-v2-view.types";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import type { SidebarWave } from "@/types/waves.types";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useId,
  type ReactNode,
} from "react";
import {
  MAIN_STAGE_PREVIEW_MAX_AGE_MS,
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

// The image and schedule can finish in either order. Only persist a loaded
// image, and keep schedule updates out of the image's render path.
function usePreviewCache(entry: MainStagePreview | null, discard: boolean) {
  const pending = useRef<MainStagePreview | null>(null);
  const loadedSrc = useRef<string | null>(null);
  useLayoutEffect(() => {
    pending.current = entry;
    if (discard) {
      saveMainStagePreview(null);
    } else if (entry?.src === loadedSrc.current) {
      saveMainStagePreview(entry);
    }
  }, [entry, discard]);

  return useCallback((src: string | null) => {
    loadedSrc.current = src;
    if (!src) saveMainStagePreview(null);
    else if (pending.current?.src === src)
      saveMainStagePreview(pending.current);
  }, []);
}

function NextMintArtwork({ wave, fallback, cacheOnly }: ArtworkProps) {
  const {
    nextMint,
    nextMintTitle,
    waveId,
    isError,
    isLoading,
    decisionsUpdatedAt,
    nextDecisionTime,
  } = useNextMintDrop({ enabled: !cacheOnly });
  const isPublic = wave.isPrivate === false && wave.isDirectMessage === false;
  const canRestore = cacheOnly && isPublic && decisionsUpdatedAt === null;
  const [saved] = useState(() =>
    canRestore ? readMainStagePreview(wave.id) : null
  );
  const restored = canRestore ? saved : null;
  const src = getWinnerSrc(nextMint) ?? restored?.src;
  const title = restored ? restored.title : nextMintTitle;
  const artist =
    src && nextMint
      ? (nextMint.author.handle ?? null)
      : (restored?.artist ?? null);
  const expiresAt = Math.min(
    nextDecisionTime ?? Infinity,
    decisionsUpdatedAt === null
      ? (restored?.expiresAt ?? Infinity)
      : decisionsUpdatedAt + MAIN_STAGE_PREVIEW_MAX_AGE_MS
  );
  const deadline = cacheOnly ? expiresAt : (nextDecisionTime ?? Infinity);
  const boundaries = useMemo(
    () => (src && Number.isFinite(deadline) ? [deadline] : []),
    [src, deadline]
  );
  const expired = useLatestTimeBoundary(boundaries) === deadline;
  const unavailable = isError || waveId !== wave.id;
  const discard =
    unavailable ||
    !isPublic ||
    expired ||
    (decisionsUpdatedAt !== null && !src);
  const shouldSave = !discard && expiresAt !== restored?.expiresAt;
  const entry = useMemo(
    () =>
      shouldSave && src
        ? { wave: wave.id, expiresAt, src, title, artist }
        : null,
    [shouldSave, wave.id, expiresAt, src, title, artist]
  );
  const onImageResult = usePreviewCache(entry, discard);

  if (isLoading) return null;
  if (unavailable || !src) return fallback;
  return (
    <MemoizedWinnerImage
      key={src}
      src={src}
      expired={expired}
      title={title}
      artist={artist}
      onImageResult={onImageResult}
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

const MemoizedWinnerImage = memo(WinnerImage);

function WinnerImage({
  src,
  expired,
  title: rawTitle,
  artist: handle,
  onImageResult,
  sizes,
  cover,
  fallback,
}: {
  readonly src: string;
  readonly expired: boolean;
  readonly title: string | null;
  readonly artist: string | null;
  readonly onImageResult: (src: string | null) => void;
  readonly sizes: string;
  readonly cover: string | null;
  readonly fallback: ReactNode;
}) {
  const locale = useBrowserLocale();
  const title = rawTitle?.trim()
    ? rawTitle
    : t(locale, "home.nextMint.untitled");
  const artist = handle ?? t(locale, "home.nextMint.anonymous");
  const titleId = useId();
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading"
  );
  const [preview, setPreview] = useState<"idle" | "focused" | "open">("idle");
  const open = preview === "open";
  // Replace expired artwork immediately. Keep an open dialog and its focus
  // target until the reader moves on.
  const showControls = status === "ready" && (!expired || preview !== "idle");
  if (status === "failed") return fallback;
  return (
    <>
      {expired ? (
        fallback
      ) : (
        <Image
          src={src}
          loading="eager"
          fill
          alt=""
          sizes={sizes}
          className="tw-object-cover"
          onLoad={() => {
            onImageResult(src);
            setStatus("ready");
          }}
          onError={() => {
            onImageResult(null);
            setStatus("failed");
          }}
        />
      )}
      {showControls && (
        <>
          {!expired && cover && (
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
            aria-disabled={expired}
            onFocus={() => setPreview("focused")}
            onBlur={(event) => {
              if (!event.relatedTarget && !document.hasFocus()) return;
              setPreview((state) => (state === "open" ? state : "idle"));
            }}
            onClick={(event) => {
              if (expired) return;
              event.currentTarget.focus({ preventScroll: true });
              setPreview("open");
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
            onClose={() => setPreview("focused")}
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
