import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import Image from "next/image";
import useIsMobileScreen from "@/hooks/isMobileScreen";
import Link from "next/link";
import { isGradientsContract, isMemesContract } from "@/helpers/Helpers";
import { Fragment } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { Tooltip } from "react-tooltip";

type MarketplaceLink = {
  key: string;
  title: string;
  alt: string;
  imageSrc: string;
  enabled: boolean;
  getHref: (contract: string, id: string | number) => string;
  shouldShow?: (contract: string) => boolean;
};

const MARKETPLACES: readonly MarketplaceLink[] = [
  {
    key: "opensea",
    title: "OpenSea",
    alt: "opensea",
    imageSrc: "/opensea.png",
    enabled: true,
    getHref: (contract: string, id: string | number) =>
      `https://opensea.io/assets/ethereum/${contract}/${id}`,
  },
  {
    key: "blur",
    title: "Blur.io",
    alt: "blur",
    imageSrc: "/blur.png",
    enabled: true,
    shouldShow: (contract: string) => isGradientsContract(contract),
    getHref: (contract: string, id: string | number) =>
      `https://blur.io/eth/asset/${contract}/${id}`,
  },
  {
    key: "manifold",
    title: "Manifold.xyz",
    alt: "manifold",
    imageSrc: "/manifold.svg",
    enabled: true,
    shouldShow: (contract: string) => isMemesContract(contract),
    getHref: (_contract: string, id: string | number) =>
      `https://manifold.xyz/@6529-collections/contract/1828532464/${id}`,
  },
  {
    key: "magiceden",
    title: "Magic Eden",
    alt: "magic-eden",
    imageSrc: "/magiceden.png",
    enabled: false,
    getHref: (contract: string, id: string | number) =>
      `https://magiceden.io/item-details/ethereum/${contract}/${id}`,
  },
  {
    key: "rarible",
    title: "Rarible",
    alt: "rarible",
    imageSrc: "/rarible.svg",
    enabled: true,
    getHref: (contract: string, id: string | number) =>
      `https://rarible.com/ethereum/items/${contract}:${id}`,
  },
];

export default function NFTMarketplaceLinks({
  contract,
  id,
  include6529CollectionLink = false,
}: {
  readonly contract: string;
  readonly id: string | number;
  readonly include6529CollectionLink?: boolean;
}) {
  const locale = useBrowserLocale();
  const isMobile = useIsMobileScreen();
  const size = isMobile ? 20 : 28;
  const visibleMarketplaces = MARKETPLACES.filter(
    (marketplace) =>
      marketplace.enabled &&
      (marketplace.shouldShow ? marketplace.shouldShow(contract) : true)
  );
  const shouldInclude6529CollectionLink =
    include6529CollectionLink && isMemesContract(contract);
  const marketplaces = shouldInclude6529CollectionLink
    ? [
        {
          key: "6529",
          title: "6529.io",
          alt: "6529",
          imageSrc: "/6529bgwhite.svg",
          href: `https://6529.io/the-memes/${id}`,
        },
        ...visibleMarketplaces.map((marketplace) => ({
          key: marketplace.key,
          title: marketplace.title,
          alt: marketplace.alt,
          imageSrc: marketplace.imageSrc,
          href: marketplace.getHref(contract, id),
        })),
      ]
    : visibleMarketplaces.map((marketplace) => ({
        key: marketplace.key,
        title: marketplace.title,
        alt: marketplace.alt,
        imageSrc: marketplace.imageSrc,
        href: marketplace.getHref(contract, id),
      }));

  return (
    <div className="tw-flex tw-items-center tw-gap-1.5">
      {marketplaces.map((marketplace) => {
        const tooltipId = buildTooltipId(
          "nft-marketplace",
          contract,
          id,
          marketplace.key
        );

        return (
          <Fragment key={marketplace.key}>
            <Link
              aria-label={t(locale, "drop.media.linkFallback.openAria", {
                title: marketplace.title,
              })}
              className="tw-flex tw-items-center hover:tw-opacity-75"
              href={marketplace.href}
              target="_blank"
              rel="noopener noreferrer"
              {...(!isMobile ? { "data-tooltip-id": tooltipId } : {})}
            >
              <Image
                unoptimized
                className="tw-size-6 tw-rounded-full md:tw-size-7 md:[[data-nft-card-page]_&]:tw-size-6"
                src={marketplace.imageSrc}
                alt={marketplace.alt}
                width={size}
                height={size}
              />
            </Link>
            {!isMobile && (
              <Tooltip
                id={tooltipId}
                content={marketplace.title}
                place="top"
                style={TOOLTIP_STYLES}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
