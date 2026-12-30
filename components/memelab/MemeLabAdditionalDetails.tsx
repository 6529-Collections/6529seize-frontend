"use client";

import { browserMedia } from "@/components/nft-image/utils/browser-media";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/collection-controls";
import "@/i18n/namespaces/art-browse";
import { getArtworkDownloadLabels } from "@/components/the-memes/artworkDownloadLabels";
import { getResolvedAnimationSrc } from "@/components/nft-image/utils/animation-source";
import {
  AdditionalDetailsSection,
  ArweaveLinkRow,
  EmptyDetailsState,
  MetricBlock,
  type AdditionalDetailsMediaRow,
} from "@/components/the-memes/MemePageAdditionalDetails";
import MemePropertiesGrid from "@/components/the-memes/MemePropertiesGrid";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import type { IAttribute, LabNFT } from "@/entities/INFT";
import { parseNftDescriptionToHtml, printMintDate } from "@/helpers/Helpers";
import {
  getAnimationDimensionsFromMetadata,
  getAnimationFileTypeFromMetadata,
  getImageDimensionsFromMetadata,
  getImageFileTypeFromMetadata,
} from "@/helpers/nft.helpers";
import {
  ChartBarIcon,
  LinkIcon,
  SwatchIcon,
} from "@heroicons/react/24/outline";

type MemeLabMediaMetadata = Parameters<typeof getImageFileTypeFromMetadata>[0];
type MemeLabMetadataLinks = {
  readonly image?: unknown;
  readonly animation?: unknown;
  readonly animation_url?: unknown;
};

const trimToEmpty = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

function getMemeLabMetadataAttributes(metadata: unknown): IAttribute[] {
  const attributes =
    metadata !== null && typeof metadata === "object"
      ? (metadata as { readonly attributes?: unknown }).attributes
      : undefined;

  if (!Array.isArray(attributes)) {
    return [];
  }

  return attributes.filter(
    (attribute): attribute is IAttribute =>
      attribute !== null &&
      typeof attribute === "object" &&
      typeof (attribute as { readonly trait_type?: unknown }).trait_type ===
        "string" &&
      (typeof (attribute as { readonly value?: unknown }).value === "string" ||
        typeof (attribute as { readonly value?: unknown }).value === "number")
  );
}

function getMemeLabMediaMetadata(metadata: unknown): MemeLabMediaMetadata {
  if (
    metadata === null ||
    metadata === undefined ||
    typeof metadata === "string"
  ) {
    return metadata;
  }

  if (typeof metadata === "object") {
    return metadata;
  }

  return undefined;
}

function getMemeLabMetadataLinks(metadata: unknown): MemeLabMetadataLinks {
  return metadata !== null && typeof metadata === "object" ? metadata : {};
}

function getFirstNonEmptyValue(values: readonly string[]): string {
  return values.map(browserMedia).find(Boolean) ?? "";
}

function getMemeLabArweaveRows(
  nft: LabNFT,
  locale: SupportedLocale
): AdditionalDetailsMediaRow[] {
  const downloadLabels = getArtworkDownloadLabels(locale);
  const mediaMetadata = getMemeLabMediaMetadata(nft.metadata);
  const metadataLinks = getMemeLabMetadataLinks(nft.metadata);
  const imageFormat = getImageFileTypeFromMetadata(mediaMetadata);
  const animationFormat = getAnimationFileTypeFromMetadata(mediaMetadata);
  const metadataHref = browserMedia(nft.uri);
  const metadataImageHref = trimToEmpty(metadataLinks.image);
  const nftImageHref = trimToEmpty(nft.image);
  const metadataAnimationUrlHref = trimToEmpty(metadataLinks.animation_url);
  const metadataAnimationHref = trimToEmpty(metadataLinks.animation);
  const nftAnimationHref = trimToEmpty(nft.animation);
  const artImageHref = getFirstNonEmptyValue([metadataImageHref, nftImageHref]);
  const artAnimationHref = getFirstNonEmptyValue([
    metadataAnimationUrlHref,
    metadataAnimationHref,
    nftAnimationHref,
  ]);
  const nftName = trimToEmpty(nft.name);
  const artDownloadName = nftName.length > 0 ? nftName : `meme-lab-${nft.id}`;

  return [
    ...(metadataHref
      ? [
          {
            label: t(locale, "theMemes.detail.art.links.jsonLabel"),
            title: t(locale, "theMemes.detail.art.links.jsonTitle"),
            url: metadataHref,
            openText: t(locale, "theMemes.detail.art.links.open"),
            openLabel: t(locale, "collectionControls.assets.openJson"),
          },
        ]
      : []),
    ...(artImageHref
      ? [
          {
            label:
              imageFormat?.toUpperCase() ??
              t(locale, "theMemes.detail.art.links.imageFallbackLabel"),
            title: t(locale, "theMemes.detail.art.links.imageTitle"),
            url: artImageHref,
            openText: t(locale, "theMemes.detail.art.links.open"),
            openLabel: t(locale, "theMemes.detail.art.links.openImage"),
            extension: imageFormat ?? "",
            downloadName: artDownloadName,
            downloadLabels,
          },
        ]
      : []),
    ...(artAnimationHref
      ? [
          {
            label:
              animationFormat?.toUpperCase() ??
              t(locale, "theMemes.detail.art.links.animationFallbackLabel"),
            title: t(locale, "theMemes.detail.art.links.animationTitle"),
            url: artAnimationHref,
            openText: t(locale, "theMemes.detail.art.links.open"),
            openLabel: t(locale, "theMemes.detail.art.links.openAnimation"),
            extension: animationFormat ?? "",
            downloadName: artDownloadName,
            downloadLabels,
          },
        ]
      : []),
  ];
}

function getMemeLabDetailRows(nft: LabNFT, locale: SupportedLocale) {
  const mediaMetadata = getMemeLabMediaMetadata(nft.metadata);
  const hasAnimation = Boolean(getResolvedAnimationSrc(nft));
  const imageFormat = getImageFileTypeFromMetadata(mediaMetadata);
  const animationFormat = getAnimationFileTypeFromMetadata(mediaMetadata);
  const imageDimensions = getImageDimensionsFromMetadata(mediaMetadata, locale);
  const animationDimensions = getAnimationDimensionsFromMetadata(
    mediaMetadata,
    locale
  );
  const fileType = hasAnimation ? animationFormat : imageFormat;
  const dimensions = hasAnimation ? animationDimensions : imageDimensions;
  const fileMediaKind = hasAnimation
    ? t(locale, "collectionControls.assets.animation")
    : t(locale, "collectionControls.assets.image");
  const fileTypeLabel = fileType
    ? `${fileMediaKind} - ${fileType.toUpperCase()}`
    : t(locale, "theMemes.detail.art.values.notAvailable");

  return [
    {
      key: "edition-size",
      label: t(locale, "theMemes.detail.live.edition.editionSize"),
      value:
        locale === DEFAULT_LOCALE
          ? nft.supply
          : formatInteger(locale, nft.supply),
    },
    {
      key: "collection",
      label: t(locale, "theMemes.detail.art.fields.collection"),
      value: nft.collection,
    },
    {
      key: "mint-date",
      label: t(locale, "theMemes.detail.live.artwork.mintDate"),
      value: printMintDate(nft.mint_date, locale),
    },
    {
      key: "file-type",
      label: t(locale, "home.nowMinting.editionDetails.fileType"),
      value: fileTypeLabel,
    },
    {
      key: "dimensions",
      label: t(locale, "theMemes.detail.art.fields.dimensions"),
      value: dimensions ?? t(locale, "theMemes.detail.art.values.notAvailable"),
    },
  ];
}

function MemeLabCardDescription({ nft }: { readonly nft: LabNFT }) {
  return (
    <section className="tw-max-w-4xl tw-text-pretty tw-pb-4">
      <div
        className="tw-text-base tw-font-normal tw-text-iron-300"
        dangerouslySetInnerHTML={{
          __html: parseNftDescriptionToHtml(nft.description),
        }}
      />
    </section>
  );
}

export function MemeLabAdditionalDetailsContent({
  nft,
  locale = DEFAULT_LOCALE,
}: {
  readonly nft: LabNFT;
  readonly locale?: SupportedLocale;
}) {
  const arweaveRows = getMemeLabArweaveRows(nft, locale);
  const detailRows = getMemeLabDetailRows(nft, locale);
  const attributes = getMemeLabMetadataAttributes(nft.metadata);

  return (
    <div className="tw-space-y-[34px] tw-pb-8 tw-pt-8 sm:tw-space-y-14 md:tw-space-y-8">
      {arweaveRows.length > 0 && (
        <AdditionalDetailsSection
          title={t(locale, "theMemes.detail.art.sections.arweaveLinks")}
          icon={LinkIcon}
        >
          <div>
            {arweaveRows.map((row) => (
              <ArweaveLinkRow row={row} key={`${row.label}-${row.url}`} />
            ))}
          </div>
        </AdditionalDetailsSection>
      )}

      <AdditionalDetailsSection
        title={t(locale, "artBrowse.details.cardDetailsTitle")}
        icon={ChartBarIcon}
      >
        <div className="tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 sm:tw-grid-cols-3 sm:tw-gap-x-12 sm:tw-gap-y-8 xl:tw-grid-cols-5">
          {detailRows.map((row) => (
            <MetricBlock key={row.key} label={row.label} value={row.value} />
          ))}
        </div>
      </AdditionalDetailsSection>

      <AdditionalDetailsSection
        title={t(locale, "theMemes.detail.art.sections.properties")}
        icon={SwatchIcon}
        className="md:tw-border-x-0 md:tw-border-b-0 md:tw-border-t md:tw-border-solid md:tw-border-iron-800 md:tw-pt-8"
      >
        {attributes.length > 0 ? (
          <MemePropertiesGrid attributes={attributes} locale={locale} />
        ) : (
          <EmptyDetailsState>
            {t(locale, "theMemes.detail.art.empty.noProperties")}
          </EmptyDetailsState>
        )}
      </AdditionalDetailsSection>
    </div>
  );
}

export function MemeLabOverviewDetails({ nft }: { readonly nft: LabNFT }) {
  return <MemeLabCardDescription nft={nft} />;
}
