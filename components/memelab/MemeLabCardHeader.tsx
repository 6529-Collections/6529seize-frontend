"use client";

import { usePageLinkOptions } from "@/components/i18n/LocalizedRoute";
import "@/i18n/namespaces/art-browse";
import NFTMarketplaceLinks from "@/components/nft-marketplace-links/NFTMarketplaceLinks";
import CollectDetailActions from "@/components/collect/CollectDetailActions";
import { getDistributionDetailHref } from "@/components/distribution/distributionRouteParams";
import { getMemeLabCollectionHref } from "@/components/memelab/memeLabRouteParams";
import { MemePageArtViewer } from "@/components/the-memes/MemePageArtViewer";
import { getSafeExternalUrl } from "@/components/the-memes/MemePageAdditionalDetails";
import {
  MemeArtworkDetails,
  MemeMintDateMetric,
} from "@/components/the-memes/MemePageLiveStats";
import ButtonLink from "@/components/utils/button/ButtonLink";
import type { LabExtendedData, LabNFT } from "@/entities/INFT";
import { addProtocol } from "@/helpers/Helpers";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/collection-controls";
import { ChartBarSquareIcon, LinkIcon } from "@heroicons/react/24/outline";
import { faFire } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";

const MEME_LAB_LABEL_CLASS =
  "tw-mb-1 tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-400";
const MEME_LAB_VALUE_CLASS =
  "tw-text-sm tw-font-semibold tw-leading-5 tw-text-white md:tw-text-iron-100";
const MEME_LAB_MARKET_GRID_CLASS =
  "tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 [&>*]:tw-min-w-0 sm:tw-gap-x-8 sm:[&>*]:tw-min-w-[8.5rem] xl:tw-grid-cols-3";
const MEME_LAB_CARD_DETAILS_GRID_CLASS =
  "tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 sm:tw-gap-x-8 xl:tw-grid-cols-3";
const MEME_LAB_CARD_DETAILS_ITEM_CLASS = "tw-min-w-0 sm:tw-min-w-[8.5rem]";
const MEME_LAB_SECTION_TITLE_CLASS =
  "tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-text-iron-400 md:tw-text-base md:tw-normal-case md:tw-leading-6 md:tw-text-iron-100";
export const MEME_LAB_STATS_ROW_CLASS =
  "tw-grid tw-grid-cols-2 tw-items-start tw-gap-x-4 tw-gap-y-6 [&>*]:tw-min-w-0 sm:tw-flex sm:tw-flex-wrap sm:tw-gap-x-6 sm:[&>*]:tw-min-w-[8.5rem] md:tw-gap-x-10";

const trimToEmpty = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const getMemeLabWebsiteUrls = (value: unknown): string[] =>
  trimToEmpty(value)
    .split(/[\s,]+/)
    .map((website) => website.trim())
    .filter((website) => website.length > 0);

function formatStat(locale: SupportedLocale, value: number | undefined) {
  return typeof value === "number" && value !== 0 && !Number.isNaN(value)
    ? formatInteger(locale, value)
    : "-";
}

function formatMemeLabMarketValue(
  locale: SupportedLocale,
  value: number,
  decimals = 1000
) {
  if (value <= 0) {
    return null;
  }
  return formatDecimalString(
    locale,
    String(Math.round(value * decimals) / decimals)
  );
}

function MemeLabInfoItem({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-min-w-[8.5rem]">
      <div className="tw-mb-1 md:tw-mb-2">
        <span className={MEME_LAB_LABEL_CLASS}>{label}</span>
      </div>
      <div className={MEME_LAB_VALUE_CLASS}>{children}</div>
    </div>
  );
}

export function MemeLabStatMetric({
  locale = DEFAULT_LOCALE,
  label,
  value,
  rank,
  total,
  icon,
  className,
}: {
  readonly label: string;
  readonly value: string;
  readonly locale?: SupportedLocale;
  readonly rank?: number | undefined;
  readonly total?: number | undefined;
  readonly icon?: ReactNode;
  readonly className?: string | undefined;
}) {
  return (
    <div className={className ?? "tw-min-w-[8.5rem]"}>
      <div className="tw-mb-1 tw-flex tw-items-center tw-gap-2 md:tw-mb-2">
        {icon}
        <span className={MEME_LAB_LABEL_CLASS}>{label}</span>
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1.5">
        <span className={MEME_LAB_VALUE_CLASS}>{value}</span>
        {rank !== undefined && total !== undefined && (
          <span className="tw-inline-flex tw-items-center tw-rounded-full tw-border tw-border-solid tw-border-iron-800 tw-px-2 tw-py-1 tw-text-[10px] tw-font-semibold tw-leading-none tw-text-iron-400 md:tw-py-0.5 md:tw-text-xs md:tw-font-medium md:tw-leading-4">
            {t(locale, "theMemes.detail.live.rank", {
              rank: formatStat(locale, rank),
              total: formatStat(locale, total),
            })}
          </span>
        )}
      </div>
    </div>
  );
}

function MemeLabMarketMetric({
  locale,
  label,
  value,
  decimals,
  unit,
}: {
  readonly label: string;
  readonly value: number;
  readonly locale: SupportedLocale;
  readonly decimals?: number | undefined;
  readonly unit?: string | undefined;
}) {
  const formattedValue = formatMemeLabMarketValue(locale, value, decimals);

  return (
    <div className="tw-min-w-[8.5rem]">
      <div className={MEME_LAB_LABEL_CLASS}>{label}</div>
      <div className="tw-flex tw-items-baseline">
        <span className={MEME_LAB_VALUE_CLASS}>
          {formattedValue ??
            t(locale, "theMemes.detail.live.market.unavailable")}
        </span>
        {unit && formattedValue !== null && (
          <span className="tw-ml-1.5 tw-text-sm tw-font-medium tw-leading-none tw-text-iron-400">
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}

function MemeLabMetadataLink({
  url,
  locale,
}: {
  readonly locale: SupportedLocale;
  readonly url: unknown;
}) {
  const metadataUrl = trimToEmpty(url);
  const safeMetadataUrl = getSafeExternalUrl(metadataUrl);

  if (!safeMetadataUrl) {
    return null;
  }

  return (
    <div className="tw-min-w-[8.5rem]">
      <div className={MEME_LAB_LABEL_CLASS}>
        {t(locale, "artBrowse.metadata")}
      </div>
      <Link
        href={safeMetadataUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="tw-text-sm tw-font-semibold tw-leading-5 tw-text-white tw-no-underline hover:tw-text-iron-300 md:tw-text-iron-100"
      >
        {t(locale, "common.view")}
      </Link>
    </div>
  );
}

function MemeLabDistributionPlanLink({
  nft,
  locale,
}: {
  readonly nft: LabNFT;
  readonly locale: SupportedLocale;
}) {
  const linkOptions = usePageLinkOptions(locale);
  if (!nft.has_distribution) {
    return null;
  }

  return (
    <section className="tw-pt-6">
      <ButtonLink
        href={getDistributionDetailHref({
          basePath: "/meme-lab",
          id: nft.id,
          ...linkOptions,
        })}
        variant="tertiary"
        size="xs"
      >
        {t(locale, "distribution.planLink")}
      </ButtonLink>
    </section>
  );
}

export function MemeLabStaticCardHeader({
  nft,
  nftMeta,
  showMarketplaceLinks,
  artworkFooter,
  onMarketChange,
  locale = DEFAULT_LOCALE,
}: {
  readonly nft: LabNFT;
  readonly nftMeta: LabExtendedData | undefined;
  readonly showMarketplaceLinks: boolean;
  readonly artworkFooter?: ReactNode | undefined;
  readonly onMarketChange?: (() => void) | undefined;
  readonly locale?: SupportedLocale;
}) {
  return (
    <div className="tw-mb-6 tw-grid tw-grid-cols-1 tw-gap-x-10 lg:tw-grid-cols-[minmax(0,11fr)_minmax(0,9fr)] xl:tw-gap-x-16">
      <div className="tw-relative lg:tw-flex lg:tw-flex-col lg:tw-self-stretch">
        <div className="tw-flex tw-min-w-0 tw-items-center tw-pb-5 tw-pt-2 lg:tw-flex-1">
          <MemePageArtViewer
            key={`${nft.contract}-${nft.id}`}
            nft={nft}
            showBalance={true}
          />
        </div>
        {artworkFooter}
      </div>
      <div className="tw-pt-6 md:tw-pt-8 lg:tw-pt-2">
        <MemeLabLiveDetails
          nft={nft}
          nftMeta={nftMeta}
          showMarketplaceLinks={showMarketplaceLinks}
          onMarketChange={onMarketChange}
          locale={locale}
        />
      </div>
    </div>
  );
}

function MemeLabLiveDetails({
  nft,
  nftMeta,
  showMarketplaceLinks,
  onMarketChange,
  locale,
}: {
  readonly nft: LabNFT;
  readonly nftMeta: LabExtendedData | undefined;
  readonly showMarketplaceLinks: boolean;
  readonly onMarketChange?: (() => void) | undefined;
  readonly locale: SupportedLocale;
}) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  return (
    <div data-testid="meme-lab-card-live-details" className="tw-w-full">
      <MemeArtworkDetails
        nft={nft}
        layout="aligned"
        locale={locale}
        showMintDate={!isDesktop}
      />
      <div className="tw-py-3">
        <CollectDetailActions
          desktopCard
          collection="memelab"
          tokenId={String(nft.id)}
          title={nft.name}
          locale={locale}
          {...(onMarketChange ? { onMarketChange } : {})}
        />
      </div>
      {isDesktop && (
        <section className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-8">
          <div className="tw-grid tw-grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)] tw-gap-6 [&>div>div:first-child]:tw-mb-2">
            <MemeMintDateMetric nft={nft} locale={locale} />
            <MemeLabMarketMetric
              locale={locale}
              label={t(locale, "artBrowse.mintPriceLabel")}
              value={nft.mint_price}
              decimals={100000}
              unit="ETH"
            />
          </div>
          <MemeLabDistributionPlanLink nft={nft} locale={locale} />
        </section>
      )}
      {nftMeta && (
        <section
          aria-label={t(locale, "artBrowse.details.cardDetailsTitle")}
          className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-6 md:tw-py-8"
        >
          <MemeLabCardDetailsStats nftMeta={nftMeta} locale={locale} />
        </section>
      )}
      <section className="tw-pt-6 md:tw-pt-8">
        <div className={MEME_LAB_MARKET_GRID_CLASS}>
          {!isDesktop && (
            <MemeLabMarketMetric
              locale={locale}
              label={t(locale, "artBrowse.mintPriceLabel")}
              value={nft.mint_price}
              decimals={100000}
              unit="ETH"
            />
          )}
          <MemeLabMetadataLink url={nft.uri} locale={locale} />
          {showMarketplaceLinks && (
            <div className="tw-flex tw-min-w-[8.5rem] tw-items-end">
              <NFTMarketplaceLinks contract={nft.contract} id={nft.id} />
            </div>
          )}
        </div>
        {!isDesktop && (
          <MemeLabDistributionPlanLink nft={nft} locale={locale} />
        )}
      </section>
    </div>
  );
}

function MemeLabCardDetailsStats({
  nftMeta,
  locale,
}: {
  readonly nftMeta: LabExtendedData;
  readonly locale: SupportedLocale;
}) {
  const linkOptions = usePageLinkOptions(locale);
  const websiteUrls = getMemeLabWebsiteUrls(nftMeta.website);

  return (
    <div className={MEME_LAB_CARD_DETAILS_GRID_CLASS}>
      <MemeLabStatMetric
        locale={locale}
        className={MEME_LAB_CARD_DETAILS_ITEM_CLASS}
        label={t(locale, "memeLab.sort.editionSize")}
        value={formatStat(locale, nftMeta.edition_size)}
        rank={nftMeta.edition_size_rank}
        total={nftMeta.collection_size}
      />
      {nftMeta.burnt > 0 && (
        <>
          <MemeLabStatMetric
            locale={locale}
            className={MEME_LAB_CARD_DETAILS_ITEM_CLASS}
            label={t(locale, "artBrowse.edition.burntLabel")}
            value={formatStat(locale, nftMeta.burnt)}
            icon={
              <FontAwesomeIcon
                icon={faFire}
                className="tw-h-4 tw-w-4 tw-text-red"
              />
            }
          />
          <MemeLabStatMetric
            locale={locale}
            className={MEME_LAB_CARD_DETAILS_ITEM_CLASS}
            label={t(locale, "artBrowse.edition.sizeExcludingBurntLabel")}
            value={formatStat(locale, nftMeta.edition_size_not_burnt)}
            rank={nftMeta.edition_size_not_burnt_rank}
            total={nftMeta.collection_size}
          />
        </>
      )}
      <MemeLabStatMetric
        locale={locale}
        className={MEME_LAB_CARD_DETAILS_ITEM_CLASS}
        label={t(
          locale,
          nftMeta.burnt > 0
            ? "collectionControls.assets.exBurntMuseum"
            : "collectionControls.assets.exMuseum"
        )}
        value={formatStat(locale, nftMeta.edition_size_cleaned)}
        rank={nftMeta.edition_size_cleaned_rank}
        total={nftMeta.collection_size}
      />
      <div className="tw-col-span-2 sm:tw-col-span-1">
        <MemeLabInfoItem
          label={t(locale, "theMemes.detail.art.fields.collection")}
        >
          <Link
            href={getMemeLabCollectionHref({
              collectionName: nftMeta.metadata_collection,
              ...linkOptions,
            })}
            className="tw-text-white tw-no-underline hover:tw-text-iron-300"
          >
            {nftMeta.metadata_collection}
          </Link>
        </MemeLabInfoItem>
      </div>
      {websiteUrls.length > 0 && (
        <div className="tw-col-span-2 tw-min-w-0 xl:tw-col-span-3">
          <MemeLabInfoItem label={t(locale, "artBrowse.details.websiteLabel")}>
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-items-start tw-gap-2">
              {websiteUrls.map((website) => (
                <Link
                  key={`meta-website-${website}`}
                  href={addProtocol(website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tw-inline-flex tw-w-fit tw-max-w-full tw-items-start tw-gap-2 tw-text-white tw-no-underline hover:tw-text-iron-300"
                >
                  <LinkIcon className="tw-mt-1 tw-h-4 tw-w-4 tw-flex-shrink-0 tw-text-iron-500" />
                  <span className="tw-min-w-0 tw-break-words">{website}</span>
                </Link>
              ))}
            </span>
          </MemeLabInfoItem>
        </div>
      )}
    </div>
  );
}

export function MemeLabCardVolumes({
  nft,
  locale,
}: {
  readonly nft: LabNFT;
  readonly locale: SupportedLocale;
}) {
  return (
    <section aria-labelledby="meme-lab-card-volumes-heading">
      <div className="tw-flex tw-items-center tw-gap-3">
        <ChartBarSquareIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-text-iron-500 md:tw-hidden" />
        <h3
          id="meme-lab-card-volumes-heading"
          className={MEME_LAB_SECTION_TITLE_CLASS}
        >
          {t(locale, "artBrowse.volume.cardVolumesHeading")}
        </h3>
        <div className="tw-h-px tw-min-w-10 tw-flex-grow tw-bg-gradient-to-r tw-from-iron-700 tw-to-transparent md:tw-hidden" />
      </div>
      <div className={clsx("tw-mt-6", MEME_LAB_STATS_ROW_CLASS)}>
        <MemeLabMarketMetric
          locale={locale}
          label={t(locale, "theMemes.volume.24Hours")}
          value={nft.total_volume_last_24_hours}
          decimals={100}
          unit="ETH"
        />
        <MemeLabMarketMetric
          locale={locale}
          label={t(locale, "theMemes.volume.7Days")}
          value={nft.total_volume_last_7_days}
          decimals={100}
          unit="ETH"
        />
        <MemeLabMarketMetric
          locale={locale}
          label={t(locale, "theMemes.volume.30Days")}
          value={nft.total_volume_last_1_month}
          decimals={100}
          unit="ETH"
        />
        <MemeLabMarketMetric
          locale={locale}
          label={t(locale, "theMemes.volume.allTime")}
          value={nft.total_volume}
          decimals={100}
          unit="ETH"
        />
      </div>
    </section>
  );
}
