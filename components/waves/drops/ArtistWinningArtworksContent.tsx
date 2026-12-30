import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger, formatNumber } from "@/i18n/format";
import { waveCountLabel } from "@/components/waves/utils/waveCountLabel";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import React from "react";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { withDisplayTimeZoneDate } from "@/lib/display-time-zone/displayTimeZone";
import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import MediaDisplay from "@/components/drops/view/item/content/media/MediaDisplay";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";

import { Time } from "@/helpers/time";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { convertApiDropToExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  useUserPrevoteCards,
  type ArtistPrevoteCard,
} from "@/hooks/useUserPrevoteCards";
import { useUserWinningArtworks } from "@/hooks/useUserWinningArtworks";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { faEye, faTrophy } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { Tooltip } from "react-tooltip";
import { ArtistPrevoteCollectedCard } from "./ArtistPrevoteCollectedCard";
import { DropCardOpenButton } from "./DropCardOpenButton";

interface ArtistWinningArtworksContentProps {
  readonly user: ApiProfileMin;
  readonly isOpen: boolean;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

type TrophyItem =
  | { readonly type: "winner"; readonly key: string; readonly drop: ApiDrop }
  | {
      readonly type: "prevote";
      readonly key: string;
      readonly card: ArtistPrevoteCard;
    };

const WinnerTrophyCard: React.FC<{
  readonly drop: ApiDrop;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}> = ({ drop, onDropClick }) => {
  const uiLocale = useBrowserLocale();

  const zone = useDisplayTimeZone();
  const extendedDrop = convertApiDropToExtendedDrop(drop);
  const media = drop.parts[0]?.media;
  const firstMedia = media?.[0];
  const decisionTime = drop.winning_context?.decision_time;
  const topRaters = drop.top_raters.slice(0, 3);
  const hasDecisionTime = typeof decisionTime === "number" && decisionTime > 0;

  return (
    <div
      data-testid="trophy-item-winner"
      className="tw-flex tw-h-full tw-flex-col"
    >
      <div className="tw-group tw-relative tw-isolate tw-flex tw-flex-1 tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-shadow-xl tw-transition-all tw-duration-300 tw-ease-out desktop-hover:hover:tw-border-white/20">
        <DropCardOpenButton
          title={drop.title}
          serialNo={drop.serial_no}
          onOpen={() => onDropClick(extendedDrop)}
        />
        <div className="tw-pointer-events-none tw-relative tw-z-0 tw-aspect-square tw-overflow-hidden tw-bg-iron-950">
          <div className="tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center">
            {drop.parts[0]?.media && drop.parts[0].media.length > 0 ? (
              <MediaDisplay
                media_url={drop.parts[0].media[0]!.url}
                media_mime_type={drop.parts[0].media[0]!.mime_type}
                disableMediaInteraction={true}
              />
            ) : (
              <div className="tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center tw-rounded-lg tw-bg-iron-950 tw-p-4">
                <p className="tw-line-clamp-6 tw-text-center tw-text-sm tw-text-iron-300">
                  {drop.parts[0]?.content ??
                    t(uiLocale, "waveDropControls.noContentMessage")}
                </p>
              </div>
            )}
          </div>
          <div className="tw-absolute tw-right-3 tw-top-3 tw-opacity-0 tw-transition-opacity tw-duration-300 desktop-hover:group-hover:tw-opacity-100">
            <div className="tw-flex tw-h-8 tw-w-8 tw-items-center tw-justify-center tw-rounded-full tw-bg-black/50 tw-backdrop-blur-sm">
              <FontAwesomeIcon
                icon={faEye}
                className="tw-h-3.5 tw-w-3.5 tw-text-white"
              />
            </div>
          </div>
        </div>

        <div className="tw-pointer-events-none tw-relative tw-z-0 tw-flex tw-flex-1 tw-flex-col tw-gap-2 tw-bg-iron-950 tw-p-4 [&_[data-tooltip-id]]:tw-pointer-events-auto [&_[tabindex]]:tw-pointer-events-auto [&_a]:tw-pointer-events-auto">
          <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2 empty:tw-hidden">
            {firstMedia && (
              <MediaTypeBadge
                mimeType={firstMedia.mime_type}
                dropId={drop.id}
                size="sm"
                iconClassName="focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
                tooltipPortal
                tooltipZIndex={1000002}
              />
            )}
            {drop.title && (
              <h3 className="tw-m-0 tw-line-clamp-1 tw-min-w-0 tw-flex-1 tw-text-sm tw-font-semibold tw-leading-snug tw-text-iron-100 tw-transition-colors group-hover:tw-text-white">
                {drop.title}
              </h3>
            )}
          </div>

          <div className="tw-mt-2 tw-flex tw-items-center tw-justify-between tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.08] tw-pt-2.5">
            <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-gap-x-1.5 tw-gap-y-1">
              <span className="tw-text-sm tw-font-semibold tw-tabular-nums tw-text-amber-300">
                {formatNumber(uiLocale, drop.rating, {
                  maximumFractionDigits: 20,
                })}
              </span>
              <span className="tw-whitespace-nowrap tw-text-sm tw-font-normal tw-text-iron-500">
                {t(uiLocale, "waves.leaderboard.voteSummary.total", {
                  creditType: drop.wave.voting_credit_type,
                })}
              </span>
            </div>
          </div>

          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            {topRaters.length > 0 && (
              <div className="tw-flex tw-items-center tw-gap-1">
                {topRaters.map((voter) => (
                  <div
                    key={voter.profile.handle ?? voter.profile.primary_address}
                  >
                    <Link
                      href={`/${voter.profile.handle ?? voter.profile.primary_address}`}
                      aria-label={
                        voter.profile.handle ?? voter.profile.primary_address
                      }
                      className="tw-block tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
                    >
                      {voter.profile.pfp ? (
                        <Image
                          className="tw-h-6 tw-w-6 tw-rounded-md tw-border-2 tw-border-solid tw-border-[#111] tw-bg-iron-800 tw-object-contain"
                          src={getScaledImageUri(
                            voter.profile.pfp,
                            ImageScale.W_AUTO_H_50
                          )}
                          alt={
                            voter.profile.handle ??
                            voter.profile.primary_address
                          }
                          width={24}
                          height={24}
                          data-tooltip-id={`winning-voter-${drop.id}-${voter.profile.handle ?? voter.profile.primary_address}`}
                        />
                      ) : (
                        <div
                          className="tw-h-6 tw-w-6 tw-rounded-md tw-border-2 tw-border-solid tw-border-[#111] tw-bg-iron-800"
                          data-tooltip-id={`winning-voter-${drop.id}-${voter.profile.handle ?? voter.profile.primary_address}`}
                        />
                      )}
                    </Link>
                    <Tooltip
                      id={`winning-voter-${drop.id}-${voter.profile.handle ?? voter.profile.primary_address}`}
                      style={{
                        backgroundColor: "#1F2937",
                        color: "white",
                        padding: "4px 8px",
                      }}
                    >
                      {voter.profile.handle} -{" "}
                      {formatNumber(uiLocale, voter.rating, {
                        maximumFractionDigits: 20,
                      })}
                    </Tooltip>
                  </div>
                ))}
              </div>
            )}
            <span className="tw-text-meta tw-font-normal tw-tabular-nums tw-leading-5 tw-text-iron-300">
              {formatInteger(uiLocale, drop.raters_count)}{" "}
              <span className="tw-text-iron-400">
                {waveCountLabel(uiLocale, "voters", drop.raters_count)}
              </span>
            </span>
          </div>

          {hasDecisionTime && (
            <div className="tw-flex tw-items-center tw-gap-1.5 tw-text-xs tw-font-normal tw-leading-4 tw-text-iron-500">
              <FontAwesomeIcon
                icon={faTrophy}
                className="tw-h-3.5 tw-w-3.5 tw-flex-shrink-0 tw-text-amber-300/80"
              />
              <span>
                {t(uiLocale, "waveStreamControls.remaining.wonOn", {
                  date: formatDate(
                    uiLocale,
                    Time.millis(decisionTime).toDate(),
                    withDisplayTimeZoneDate(zone, {})
                  ),
                })}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ArtistWinningArtworksContent: React.FC<
  ArtistWinningArtworksContentProps
> = ({ user, isOpen, onDropClick }) => {
  const locale = useBrowserLocale();
  const { winningDrops, isLoading: isWinningDropsLoading } =
    useUserWinningArtworks({
      user,
      enabled: isOpen,
    });
  const { prevoteCards, isLoading: isPrevoteCardsLoading } =
    useUserPrevoteCards({
      user,
      enabled: isOpen,
    });

  const isLoading = isWinningDropsLoading || isPrevoteCardsLoading;
  const trophyItems = React.useMemo<TrophyItem[]>(
    () => [
      ...winningDrops.map((drop) => ({
        type: "winner" as const,
        key: `winner-${drop.id}`,
        drop,
      })),
      ...prevoteCards.map((card) => ({
        type: "prevote" as const,
        key: `artist-prevote-card-${card.token_id}`,
        card,
      })),
    ],
    [prevoteCards, winningDrops]
  );

  if (isLoading) {
    return (
      <div
        data-artist-preview-loading="true"
        className="tw-flex tw-h-[var(--artist-preview-panel-height,24rem)] tw-min-h-24 tw-items-center tw-justify-center"
      >
        <div className="tw-flex tw-flex-col tw-items-center tw-gap-4">
          <div className="tw-h-8 tw-w-8 tw-animate-spin tw-rounded-full tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-400"></div>
          <span className="tw-animate-fade-in-out tw-text-sm tw-text-iron-400">
            {t(
              locale,
              "waves.dropControls.artistProfile.loadingMintedMemesStatus"
            )}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="tw-relative tw-z-[100] tw-max-h-[calc(75vh-120px)] tw-overflow-y-auto tw-px-6 tw-pb-6 tw-pt-4 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300 sm:tw-max-h-[calc(90vh-140px)]">
      {trophyItems.length > 0 && (
        <div className="tw-grid tw-grid-cols-1 tw-gap-6 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
          {trophyItems.map((item) =>
            item.type === "winner" ? (
              <WinnerTrophyCard
                key={item.key}
                drop={item.drop}
                onDropClick={onDropClick}
              />
            ) : (
              <div
                key={item.key}
                data-testid="trophy-item-prevote"
                className="tw-relative tw-flex tw-h-full tw-flex-col"
              >
                <ArtistPrevoteCollectedCard card={item.card} />
              </div>
            )
          )}
        </div>
      )}

      {trophyItems.length === 0 && (
        <div className="tw-flex tw-h-72 tw-items-center tw-justify-center">
          <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
            {t(locale, "waves.dropControls.artistProfile.noMintedMemesMessage")}
          </p>
        </div>
      )}
    </div>
  );
};
