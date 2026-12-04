"use client";

import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import ClientOnly from "@/components/client-only/ClientOnly";
import ContentModerationDropActions from "@/components/content-moderation/ContentModerationDropActions";
import ReportDropModal from "@/components/content-moderation/ReportDropModal";
import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import DropListItemContentMedia from "@/components/drops/view/item/content/media/DropListItemContentMedia";
import MainStageMemeCardLink, {
  isValidMemeCardId,
} from "@/components/memes/drops/MainStageMemeCardLink";
import MemeDropTraits from "@/components/memes/drops/MemeDropTraits";
import { getMintTimelineDetails } from "@/components/meme-calendar/meme-calendar.helpers";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import CommonDropdownItemsMobileWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import WaveDropActionsOpen from "@/components/waves/drops/WaveDropActionsOpen";
import ParticipationDropVoteDetailsTrigger from "@/components/waves/drops/participation/ratings/ParticipationDropVoteDetailsTrigger";
import WaveDropMobileMenuCopyLink from "@/components/waves/drops/WaveDropMobileMenuCopyLink";
import WaveDropMobileMenuOpen from "@/components/waves/drops/WaveDropMobileMenuOpen";
import WaveDropTime from "@/components/waves/drops/time/WaveDropTime";
import { WithDropAuthorSignedMarker } from "@/components/waves/drops/signature/DropAuthorSignedMarker";
import { DropAuthorBadges } from "@/components/waves/drops/DropAuthorBadges";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import type { ApiDropV2View } from "@/services/api/drop-v2-view.types";
import { formatNumberWithCommas } from "@/helpers/Helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { convertApiDropToExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  WAVE_VOTE_STATS_LABELS,
  WAVE_VOTING_LABELS,
} from "@/helpers/waves/waves.constants";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import useLongPressInteraction from "@/hooks/useLongPressInteraction";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { formatDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { withDisplayTimeZoneDate } from "@/lib/display-time-zone/displayTimeZone";
import Image from "next/image";
import Link from "next/link";
import React from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "react-tooltip";
import WaveWinnersDropHeaderAuthorPfp from "./header/WaveWinnersDropHeaderAuthorPfp";
import { WaveWinnerIdentity } from "../identity/WaveWinnerIdentity";

interface MemesWaveWinnersDropProps {
  readonly winner: Omit<ApiWaveDecisionWinner, "drop"> & {
    readonly drop: ApiDropV2View;
  };
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

const isClickFromCardDom = (
  event: React.MouseEvent<HTMLDivElement>
): boolean => {
  return event.currentTarget.contains(event.target as Node);
};

const getNonEmptyText = (
  value: string | null | undefined
): string | undefined => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
};

const getMetadataValue = (
  winner: ApiWaveDecisionWinner,
  dataKey: string
): string | undefined =>
  getNonEmptyText(
    winner.drop.metadata.find((metadata) => metadata.data_key === dataKey)
      ?.data_value
  );

function MemesWinnerMintDate({ memeCardId }: { readonly memeCardId: number }) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const mintDate = React.useMemo(() => {
    try {
      const instantUtc = getMintTimelineDetails(memeCardId).instantUtc;
      return Number.isFinite(instantUtc.getTime()) ? instantUtc : null;
    } catch {
      return null;
    }
  }, [memeCardId]);

  if (!mintDate) {
    return null;
  }

  const mintDateLabel = formatDate(
    locale,
    mintDate,
    withDisplayTimeZoneDate(zone, {
      weekday: "long",
      month: "long",
      day: "numeric",
    })
  );

  return (
    <p className="tw-mb-0 tw-mt-2 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-1.5 tw-text-sm tw-leading-5">
      <span className="tw-whitespace-nowrap tw-font-normal tw-text-iron-400">
        {t(locale, "theMemes.detail.live.artwork.mintDateLabel")}
      </span>
      <time
        className="tw-font-medium tw-text-iron-200"
        dateTime={mintDate.toISOString()}
      >
        {mintDateLabel}
      </time>
    </p>
  );
}

export const MemesWaveWinnersDrop: React.FC<MemesWaveWinnersDropProps> = ({
  winner,
  wave,
  onDropClick,
}) => {
  // Get device info from useDeviceInfo hook
  const { hasTouchScreen } = useDeviceInfo();
  const phoneLayout = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const [isReportOpen, setIsReportOpen] = React.useState(false);
  const suppressNextClickRef = React.useRef(false);

  const handleInteractionStart = React.useCallback(() => {
    suppressNextClickRef.current = true;
  }, []);

  const handleClickCapture = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isClickFromCardDom(event)) {
        return;
      }

      if (!suppressNextClickRef.current) {
        return;
      }

      suppressNextClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    []
  );

  const handleMenuClickCapture = React.useCallback(() => {
    suppressNextClickRef.current = false;
  }, []);

  // Use long press interaction hook with touch screen info from device hook
  const { isActive, setIsActive, touchHandlers } = useLongPressInteraction({
    hasTouchScreen,
    onInteractionStart: handleInteractionStart,
    preventDefault: false,
  });

  const handleMobileMenuOpenChange = React.useCallback(
    (nextIsActive: boolean) => {
      if (!nextIsActive) {
        suppressNextClickRef.current = false;
      }

      setIsActive(nextIsActive);
    },
    [setIsActive]
  );

  const handleMobileMenuClose = React.useCallback(() => {
    handleMobileMenuOpenChange(false);
  }, [handleMobileMenuOpenChange]);

  const title =
    getNonEmptyText(winner.drop.title) ??
    getMetadataValue(winner, "title") ??
    "Artwork Title";
  const description =
    getNonEmptyText(winner.drop.parts.at(0)?.content) ??
    getMetadataValue(winner, "description") ??
    "This is an artwork submission for The Memes collection.";

  const artworkMedia = winner.drop.parts.at(0)?.media.at(0);
  const memeCardId = winner.drop.submission_context?.meme_card_id;

  const rating = winner.drop.rating || 0;
  const topVoters = winner.drop.top_raters.slice(0, 3);
  const creditType = WAVE_VOTING_LABELS[wave.voting.credit_type];

  // Check if user has voted
  const hasUserVoted =
    winner.drop.context_profile_context?.rating !== undefined &&
    winner.drop.context_profile_context.rating !== 0;
  const userVote = winner.drop.context_profile_context?.rating ?? 0;
  const isUserVoteNegative = userVote < 0;
  const totalVoteClass = rating < 0 ? "tw-text-rose-400" : "tw-text-iron-100";
  const userVoteClass = isUserVoteNegative
    ? "tw-text-rose-400"
    : "tw-text-iron-50";

  // Convert the drop to ExtendedDrop using the helper function
  const extendedDrop = convertApiDropToExtendedDrop(winner.drop);

  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isClickFromCardDom(event)) {
        return;
      }

      onDropClick(extendedDrop);
    },
    [extendedDrop, onDropClick]
  );

  const author = (
    <div className="tw-order-1 tw-px-[13px] tw-pb-[13px] md:tw-order-none md:tw-border-x-0 md:tw-border-b md:tw-border-t-0 md:tw-border-solid md:tw-border-white/5 md:tw-py-[8px]">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-[13px]">
        <div className="tw-flex tw-gap-x-2 max-md:tw-min-w-0">
          <WaveWinnersDropHeaderAuthorPfp winner={winner} size="sm" />
          <div className="tw-flex tw-items-center max-md:tw-min-w-0">
            <div className="-tw-mt-0.5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-1.5 tw-gap-y-1">
              {winner.drop.author.handle ? (
                <UserProfileTooltipWrapper user={winner.drop.author.handle}>
                  <Link
                    href={`/${winner.drop.author.handle}`}
                    onClick={(e) => e.stopPropagation()}
                    scroll={false}
                    className="tw-no-underline desktop-hover:hover:tw-underline max-md:tw-min-w-0 max-md:tw-break-words"
                  >
                    <span
                      data-wave-typography="preserve"
                      className="tw-text-sm tw-font-semibold tw-text-white"
                    >
                      {winner.drop.author.handle}
                    </span>
                  </Link>
                </UserProfileTooltipWrapper>
              ) : (
                <Link
                  href={`/${winner.drop.author.handle ?? winner.drop.author.primary_address}`}
                  onClick={(e) => e.stopPropagation()}
                  scroll={false}
                  className="tw-no-underline desktop-hover:hover:tw-underline max-md:tw-min-w-0 max-md:tw-break-words"
                >
                  <span
                    data-wave-typography="preserve"
                    className="tw-text-sm tw-font-semibold tw-text-white"
                  >
                    {winner.drop.author.handle ?? winner.drop.author.id}
                  </span>
                </Link>
              )}
              <UserCICAndLevel
                level={winner.drop.author.level}
                size={UserCICAndLevelSize.SMALL}
              />
              <DropAuthorBadges
                profile={winner.drop.author}
                wave={winner.drop.wave}
                tooltipIdPrefix={`memes-winner-author-badges-${winner.drop.id}`}
              />

              <span className="tw-text-xs tw-text-iron-600">•</span>

              <WithDropAuthorSignedMarker drop={winner.drop}>
                <WaveDropTime timestamp={winner.drop.created_at} />
              </WithDropAuthorSignedMarker>
            </div>
          </div>
        </div>

        {!hasTouchScreen && (
          <div className="tw-flex tw-flex-shrink-0 tw-items-center">
            <div className="tw-h-8">
              <WaveDropActionsOpen drop={extendedDrop} />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const submission = (
    <div className="tw-relative tw-grid tw-grid-cols-1 tw-gap-y-[5px] tw-p-[13px] md:tw-pl-[41px]">
      <div className="tw-min-w-0">
        <div className="tw-flex tw-items-start tw-gap-x-[8px]">
          <MediaTypeBadge
            mimeType={artworkMedia?.mime_type}
            dropId={winner.drop.id}
            size="xs"
            className="md:tw-absolute md:tw-left-[13px] md:tw-top-[13px]"
          />
          <div className="tw-flex tw-min-h-5 tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-[8px] tw-gap-y-[3px]">
            <h3
              data-wave-typography="preserve"
              className="tw-mb-0 tw-mt-0 tw-text-base tw-font-semibold tw-leading-tight tw-text-iron-100 max-md:tw-min-w-0 max-md:tw-break-words"
            >
              {title}
            </h3>
            <MainStageMemeCardLink memeCardId={memeCardId} variant="minimal" />
          </div>
        </div>
        {isValidMemeCardId(memeCardId) ? (
          <ClientOnly>
            <MemesWinnerMintDate memeCardId={memeCardId} />
          </ClientOnly>
        ) : null}
      </div>
      <p className="tw-mb-0 tw-line-clamp-2 tw-text-sm tw-leading-5 tw-text-iron-300/80 max-md:tw-mt-0">
        {description}
      </p>
    </div>
  );

  const artwork = (
    <div className="tw-order-first tw-pt-[13px] empty:tw-hidden md:tw-contents">
      <WaveWinnerIdentity
        drop={winner.drop}
        variant="full"
        cardVariant="chat"
        className="tw-px-[13px] tw-pb-[13px]"
      />
      {artworkMedia && (
        <div
          data-testid="memes-winner-artwork"
          className="tw-flex tw-h-96 tw-justify-center tw-bg-iron-900/30"
        >
          <DropListItemContentMedia
            media_mime_type={artworkMedia.mime_type}
            media_url={artworkMedia.url}
            isCompetitionDrop={true}
            fillVideoContainer={true}
            videoAlign="center"
          />
        </div>
      )}
    </div>
  );

  return (
    <div
      data-testid="memes-winner-card"
      onClickCapture={handleClickCapture}
      onClick={handleClick}
      className="touch-select-none tw-w-full tw-cursor-pointer tw-rounded-xl tw-transition-all tw-duration-300 tw-ease-out"
    >
      <div className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-iron-900 tw-bg-iron-950 tw-transition-all tw-duration-200 tw-ease-out desktop-hover:hover:tw-border-white/10">
        <div className="tw-flex tw-flex-col" {...touchHandlers}>
          {!phoneLayout && (
            <>
              {author}
              {submission}
            </>
          )}
          {/* Keep the media mounted in place when the reading order changes. */}
          {artwork}
          {phoneLayout && (
            <>
              {submission}
              {author}
            </>
          )}

          {/* Footer Section: Traits + Vote Summary */}
          <div className="tw-order-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/5 tw-bg-iron-900/30 tw-px-[13px] tw-py-3 md:tw-order-none lg:tw-space-y-[13px]">
            <MemeDropTraits drop={winner.drop} />

            <div className="tw-flex tw-w-full tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-[13px] tw-gap-y-[8px] md:tw-justify-start">
              <div className="tw-flex tw-max-w-full tw-flex-wrap tw-items-center tw-gap-x-[13px] tw-gap-y-[8px] md:tw-contents">
                <div className="tw-flex tw-items-baseline tw-gap-x-1 tw-whitespace-nowrap tw-leading-5">
                  <span
                    data-wave-typography="preserve"
                    className={`tw-text-body tw-font-semibold tw-tabular-nums tw-tracking-identity ${totalVoteClass}`}
                  >
                    {formatNumberWithCommas(rating)}
                  </span>
                  <span
                    data-wave-vote-total
                    className="tw-whitespace-nowrap tw-text-label tw-font-medium tw-uppercase tw-tracking-ordinal tw-text-iron-500"
                  >
                    {creditType} {WAVE_VOTE_STATS_LABELS.TOTAL}
                  </span>
                </div>

                {hasUserVoted && (
                  <div className="tw-flex tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-text-sm tw-leading-5">
                    <div className="tw-flex tw-items-baseline tw-gap-x-1">
                      <span className="tw-font-normal tw-text-iron-400">
                        {WAVE_VOTE_STATS_LABELS.YOUR_VOTES}:
                      </span>
                      <span className={`tw-font-medium ${userVoteClass}`}>
                        {isUserVoteNegative && "-"}
                        {formatNumberWithCommas(Math.abs(userVote))}{" "}
                        <span className="tw-font-normal tw-text-iron-400">
                          {creditType}
                        </span>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div
                data-testid="memes-winner-voters"
                className="tw-flex tw-items-center tw-gap-2 tw-whitespace-nowrap tw-text-sm tw-leading-5 md:tw-ml-auto"
              >
                {topVoters.length > 0 && (
                  <div className="tw-flex tw-items-center -tw-space-x-2">
                    {topVoters.map((voter) => (
                      <React.Fragment key={voter.profile.handle}>
                        <Link
                          href={`/${voter.profile.handle ?? voter.profile.id}`}
                          onClick={(e) => e.stopPropagation()}
                          scroll={false}
                          className="tw-transition-transform desktop-hover:hover:tw-translate-y-[-2px]"
                          data-tooltip-id={`voter-${voter.profile.handle ?? voter.profile.primary_address}-${voter.rating}`}
                        >
                          {voter.profile.pfp ? (
                            <Image
                              className="tw-h-6 tw-w-6 tw-rounded-md tw-border-2 tw-border-solid tw-border-[#111] tw-bg-iron-800 tw-object-contain"
                              src={getScaledImageUri(
                                voter.profile.pfp,
                                ImageScale.W_AUTO_H_50
                              )}
                              alt={`${
                                voter.profile.handle ?? voter.profile.id
                              }'s profile picture`}
                              width={24}
                              height={24}
                            />
                          ) : (
                            <div className="tw-h-6 tw-w-6 tw-rounded-md tw-border-2 tw-border-solid tw-border-[#111] tw-bg-iron-800" />
                          )}
                        </Link>
                        <Tooltip
                          id={`voter-${voter.profile.handle ?? voter.profile.primary_address}-${voter.rating}`}
                          place="top"
                          offset={8}
                          opacity={1}
                          positionStrategy="fixed"
                          style={TOOLTIP_STYLES}
                        >
                          {voter.profile.handle} -{" "}
                          {formatNumberWithCommas(voter.rating)}
                        </Tooltip>
                      </React.Fragment>
                    ))}
                  </div>
                )}
                <ParticipationDropVoteDetailsTrigger
                  drop={winner.drop}
                  density="gallery"
                  visualVariant="memes"
                />
              </div>
            </div>
          </div>

          {/* Touch slide-up menu */}
          {hasTouchScreen &&
            createPortal(
              <CommonDropdownItemsMobileWrapper
                isOpen={isActive}
                setOpen={handleMobileMenuOpenChange}
              >
                <div
                  onClickCapture={handleMenuClickCapture}
                  className="tw-grid tw-grid-cols-1 tw-gap-y-2"
                >
                  {/* Open drop option */}
                  <WaveDropMobileMenuOpen
                    drop={extendedDrop}
                    onOpenChange={handleMobileMenuClose}
                  />
                  <WaveDropMobileMenuCopyLink
                    drop={extendedDrop}
                    onCopy={() => setIsActive(false)}
                  />
                  <ContentModerationDropActions
                    drop={extendedDrop}
                    mobile
                    onReport={() => {
                      handleMobileMenuClose();
                      setIsReportOpen(true);
                    }}
                  />
                </div>
              </CommonDropdownItemsMobileWrapper>,
              document.body
            )}
          <ReportDropModal
            drop={extendedDrop}
            isOpen={isReportOpen}
            onClose={() => setIsReportOpen(false)}
          />
        </div>
      </div>
    </div>
  );
};
