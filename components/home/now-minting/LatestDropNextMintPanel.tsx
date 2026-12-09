"use client";
import { MemeCollaboratorCredits } from "@/components/waves/memes/collaborations/MemeCollaboratorCredits";

import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import DropListItemContentMedia from "@/components/drops/view/item/content/media/DropListItemContentMedia";
import {
  isValidMemeCardId,
  MainStageMemeCardPill,
} from "@/components/memes/drops/MainStageMemeCardLink";
import {
  formatFullDateTime,
  getCanonicalNextMintNumber,
  getMintTimelineDetails,
} from "@/components/meme-calendar/meme-calendar.helpers";
import type { ApiDropV2View } from "@/services/api/drop-v2-view.types";
import { ImageScale } from "@/helpers/image.helpers";
import { isUploadedDropGif } from "@/helpers/gif-preview.helpers";
import { getDropPreviewImageUrl } from "@/helpers/waves/drop.helpers";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger, formatTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import HomeArtworkFrame from "./HomeArtworkFrame";
import ArtistPill from "./ArtistPill";
import LatestDropAllowlistStatus from "./LatestDropAllowlistStatus";
import LatestDropNextMintSubscribe from "./LatestDropNextMintSubscribe";
import NowMintingStatsItem from "./NowMintingStatsItem";

interface LatestDropNextMintPanelProps {
  readonly drop: ApiDropV2View;
  readonly linkMemeCard?: boolean;
  readonly locale?: SupportedLocale;
}

const NEXT_MINT_DATE_LOCALE = "en-GB";

const formatDropTimestamp = (
  timestamp: number,
  locale: SupportedLocale
): string | null => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const dateLabel = formatDate(locale, date, {
    month: "short",
    day: "numeric",
  });
  const timeLabel = formatTime(locale, date, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return `${dateLabel} · ${timeLabel}`;
};

const getMinuteClockSnapshot = () => Math.floor(Date.now() / 60_000);
const getServerMinuteClockSnapshot = () => null;
const subscribeToMinuteClock = (onStoreChange: () => void) => {
  const intervalId = globalThis.setInterval(onStoreChange, 60_000);
  return () => globalThis.clearInterval(intervalId);
};

export function LatestDropNextMintPanelSkeleton() {
  return (
    <div className="tw-relative tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/5 tw-bg-iron-950 tw-shadow-[0_24px_60px_rgba(0,0,0,0.2)] motion-reduce:[&_*]:tw-animate-none">
      <div className="tw-grid tw-grid-cols-1 tw-items-stretch lg:tw-grid-cols-12 xl:tw-grid-cols-9">
        <div className="tw-flex tw-p-0 lg:tw-col-span-6 xl:tw-col-span-5">
          <div className="tw-relative tw-min-h-[clamp(360px,65vw,640px)] tw-w-full tw-bg-iron-800/50 motion-safe:tw-animate-pulse" />
        </div>
        <div className="tw-flex tw-min-w-0 tw-items-center tw-bg-iron-950 tw-p-5 md:tw-p-6 lg:tw-col-span-6 lg:tw-p-8 xl:tw-col-span-4">
          <div className="tw-flex tw-w-full tw-flex-col tw-gap-8">
            <div className="tw-space-y-2">
              <div className="tw-h-4 tw-w-24 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
              <div className="tw-h-7 tw-w-3/4 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
              <div className="tw-h-4 tw-w-32 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
            </div>
            <div className="tw-h-24 tw-w-full tw-animate-pulse tw-rounded-xl tw-bg-primary-500/[0.06]" />
            <div className="tw-grid tw-grid-cols-2 tw-gap-x-8 tw-gap-y-5">
              {["wave", "mint-date", "submitted", "rating"].map((stat) => (
                <div key={stat} className="tw-space-y-2">
                  <div className="tw-h-4 tw-w-16 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
                  <div className="tw-h-6 tw-w-24 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LatestDropNextMintPanel({
  drop,
  linkMemeCard = true,
  locale: requestedLocale,
}: LatestDropNextMintPanelProps) {
  const { hasTouchScreen } = useDeviceInfo();
  const browserLocale = useBrowserLocale();
  const locale = requestedLocale ?? browserLocale;
  const media = drop.parts[0]?.media[0];
  const isImage = media?.mime_type.startsWith("image/") ?? false;
  const useGifPoster = isImage && isUploadedDropGif(media?.url ?? "");
  const isHtml = media?.mime_type === "text/html";
  const htmlPreviewImageUrl =
    hasTouchScreen && isHtml
      ? (getDropPreviewImageUrl(drop.metadata) ?? undefined)
      : undefined;
  const title =
    drop.title ??
    drop.metadata.find((metadata) => metadata.data_key === "title")
      ?.data_value ??
    t(locale, "home.nextMint.untitled");
  const author = drop.author;
  const authorHandle = author.handle ?? author.primary_address;
  const authorName = author.handle ?? t(locale, "home.nextMint.anonymous");
  const description =
    drop.metadata.find((metadata) => metadata.data_key === "description")
      ?.data_value ?? null;
  const mappedMemeCardId = drop.submission_context?.meme_card_id;
  const hasMappedMemeCard = isValidMemeCardId(mappedMemeCardId);
  const minuteClock = useSyncExternalStore(
    subscribeToMinuteClock,
    getMinuteClockSnapshot,
    getServerMinuteClockSnapshot
  );
  // Local times depend on the visitor's time zone after hydration.
  const submittedAt =
    minuteClock === null ? null : formatDropTimestamp(drop.created_at, locale);
  const fallbackNow =
    minuteClock === null ? null : new Date(minuteClock * 60_000);
  let nextMintCardId: number | null = null;
  if (hasMappedMemeCard) {
    nextMintCardId = mappedMemeCardId;
  } else if (fallbackNow) {
    nextMintCardId = getCanonicalNextMintNumber(fallbackNow);
  }
  // Once a drop is mapped, its Meme Card ID is authoritative for its mint schedule.
  const nextMintStart = nextMintCardId
    ? getMintTimelineDetails(nextMintCardId).instantUtc
    : null;
  const nextMintDateTime =
    nextMintStart && minuteClock !== null
      ? formatFullDateTime(nextMintStart, "local", NEXT_MINT_DATE_LOCALE, {
          hour12: false,
        })
      : "—";
  return (
    <div className="tw-relative tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.03] tw-bg-iron-950 tw-shadow-[0_24px_60px_rgba(0,0,0,0.2)] group-data-[home-next-drop]/home-next-drop:tw-border-white/[0.08] group-data-[home-next-drop]/home-next-drop:tw-shadow-none">
      <div className="tw-grid tw-grid-cols-1 tw-items-stretch lg:tw-grid-cols-12 group-data-[home-next-drop]/home-next-drop:lg:tw-min-h-[min(clamp(480px,40vw,580px),calc(100svh_-_240px))] xl:tw-grid-cols-9">
        <div
          data-home-artwork-column
          data-home-artwork-is-image={isImage}
          className="tw-flex tw-items-center tw-p-0 lg:tw-col-span-6 xl:tw-col-span-5"
        >
          <HomeArtworkFrame
            reserveMobileHeight={
              !isImage && !media?.mime_type.includes("video")
            }
            fitImageToDetails={isImage}
            reserveImageFrame={isImage}
            keepMobileImageFrame={useGifPoster}
          >
            {media ? (
              <DropListItemContentMedia
                media_mime_type={media.mime_type}
                media_url={media.url}
                imageObjectPosition="center"
                artworkVideoLayout
                videoAlign="center"
                imageScale={ImageScale.AUTOx600}
                disableAutoPlay={hasTouchScreen}
                disableModal={hasTouchScreen && !useGifPoster}
                showOriginalQualityToggle={useGifPoster}
                preferGifPoster={useGifPoster}
                imageLoadingLayout={useGifPoster ? "frame" : undefined}
                htmlIframeContainerClassName="tw-w-full"
                htmlPreviewImageUrl={htmlPreviewImageUrl}
                loadStrategy="eager"
              />
            ) : (
              <div className="tw-flex tw-size-full tw-items-center tw-justify-center tw-bg-black/40">
                <span className="tw-text-sm tw-text-white/40">
                  {t(locale, "home.nextMint.noImage")}
                </span>
              </div>
            )}
          </HomeArtworkFrame>
        </div>

        <div className="tw-relative tw-flex tw-min-w-0 tw-items-center tw-bg-iron-950 tw-p-5 group-data-[home-next-drop]/home-next-drop:tw-bg-transparent group-data-[home-next-drop]/home-next-drop:max-lg:tw-py-8 md:tw-p-6 lg:tw-col-span-6 lg:tw-p-8 xl:tw-col-span-4">
          <div className="tw-flex tw-w-full tw-flex-col tw-gap-8">
            <div className="tw-flex tw-flex-col">
              <div className="tw-flex tw-min-h-5 tw-flex-wrap tw-items-center tw-gap-3">
                <div className="tw-flex tw-items-center tw-gap-2">
                  <span className="tw-size-1.5 tw-rounded-full tw-bg-emerald-400/60" />
                  <span className="tw-text-[11px] tw-font-medium tw-uppercase tw-leading-5 tw-tracking-wider tw-text-emerald-400/70 group-data-[home-next-drop]/home-next-drop:tw-text-iron-300">
                    {t(locale, "home.nextMint.status")}
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className="tw-h-3 tw-w-px tw-bg-white/10"
                />
                <MainStageMemeCardPill
                  memeCardId={mappedMemeCardId}
                  href={
                    linkMemeCard && hasMappedMemeCard
                      ? `/the-memes/${mappedMemeCardId}`
                      : undefined
                  }
                  variant="subtle"
                />
              </div>
              <Link
                data-home-action="Open drop"
                href={`/waves?wave=${drop.wave.id}&drop=${drop.id}`}
                className="tw-mt-3 tw-w-fit tw-max-w-full tw-text-balance tw-rounded-sm tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 tw-no-underline tw-transition-colors tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-4 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-300 motion-reduce:tw-transition-none md:tw-text-3xl"
              >
                {title}
              </Link>

              {description && (
                <p className="tw-mt-3 tw-line-clamp-3 tw-text-sm tw-leading-6 tw-text-iron-400">
                  {description}
                </p>
              )}

              <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
                {media?.mime_type && (
                  <MediaTypeBadge
                    mimeType={media.mime_type}
                    dropId={drop.id}
                    size="sm"
                  />
                )}
                <ArtistPill
                  appearance="minimal"
                  pfp={author.pfp}
                  label={authorName}
                  href={authorHandle ? `/${authorHandle}` : undefined}
                  profileHandle={author.handle ?? undefined}
                />
              </div>

              {(drop.collaborators?.length ?? 0) > 0 && (
                <div className="tw-mt-4">
                  <MemeCollaboratorCredits
                    collaborators={drop.collaborators}
                    layout="stacked"
                  />
                </div>
              )}
            </div>

            <div className="tw-relative tw-grid tw-grid-cols-2 tw-gap-x-8 tw-gap-y-5 group-data-[home-next-drop]/home-next-drop:before:tw-pointer-events-none group-data-[home-next-drop]/home-next-drop:before:tw-absolute group-data-[home-next-drop]/home-next-drop:before:tw-inset-x-0 group-data-[home-next-drop]/home-next-drop:before:-tw-top-4 group-data-[home-next-drop]/home-next-drop:before:tw-h-px group-data-[home-next-drop]/home-next-drop:before:tw-bg-white/[0.06] group-data-[home-next-drop]/home-next-drop:before:tw-content-['']">
              <div className="tw-col-span-2 sm:tw-col-span-1">
                <NowMintingStatsItem
                  appearance="compact"
                  label={t(locale, "home.nextMint.stats.wave")}
                  value={
                    <Link
                      data-home-action="Open wave"
                      href={`/waves/${drop.wave.id}`}
                      className="tw-inline-flex tw-max-w-full tw-items-center tw-rounded-sm tw-text-iron-200 tw-no-underline tw-transition-colors tw-duration-200 tw-ease-out focus-visible:tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-primary-300 motion-reduce:tw-transition-none"
                    >
                      <span className="tw-min-w-0 tw-truncate">
                        {drop.wave.name}
                      </span>
                    </Link>
                  }
                />
              </div>
              <NowMintingStatsItem
                appearance="compact"
                label={t(locale, "home.nextMint.stats.submitted")}
                value={submittedAt ?? "—"}
              />
              <NowMintingStatsItem
                appearance="compact"
                label={t(locale, "home.nextMint.stats.rating")}
                value={`${formatInteger(locale, drop.rating)} TDH`}
              />
              <div className="tw-col-span-2 sm:tw-col-span-1">
                <NowMintingStatsItem
                  appearance="compact"
                  label={t(locale, "theMemes.detail.live.artwork.mintDate")}
                  value={nextMintDateTime}
                  allowWrap
                />
              </div>
            </div>

            {nextMintCardId !== null && (
              <div className="tw-relative tw-flex tw-flex-col tw-gap-3 group-data-[home-next-drop]/home-next-drop:before:tw-pointer-events-none group-data-[home-next-drop]/home-next-drop:before:tw-absolute group-data-[home-next-drop]/home-next-drop:before:tw-inset-x-0 group-data-[home-next-drop]/home-next-drop:before:-tw-top-4 group-data-[home-next-drop]/home-next-drop:before:tw-h-px group-data-[home-next-drop]/home-next-drop:before:tw-bg-white/[0.06] group-data-[home-next-drop]/home-next-drop:before:tw-content-['']">
                {hasMappedMemeCard ? (
                  <LatestDropAllowlistStatus tokenId={mappedMemeCardId} />
                ) : null}
                <LatestDropNextMintSubscribe tokenId={nextMintCardId} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
