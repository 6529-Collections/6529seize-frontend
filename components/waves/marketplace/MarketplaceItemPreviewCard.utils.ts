import "@/i18n/namespaces/wave-link-previews";
import { t } from "@/i18n/messages";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import type { MouseEvent } from "react";

import { getInternalLinkPath } from "@/helpers/internalLink";
import type {
  MarketplaceBrand,
  ResolvedPreviewHref,
} from "./MarketplaceItemPreviewCard.types";
import { getMarketplaceUrlKind } from "./urlKind";

interface BuildMarketplaceCtaLabelParams {
  readonly locale?: SupportedLocale | undefined;
  readonly normalizedPrice: string;
  readonly marketplaceBrand: MarketplaceBrand | null;
}

export const resolvePreviewHref = (href: string): ResolvedPreviewHref => {
  const internalPath = getInternalLinkPath(href);
  if (internalPath !== null) {
    return { href: internalPath };
  }

  return {
    href,
    target: "_blank",
    rel: "noopener noreferrer",
  };
};

export const stopPropagation = (event: MouseEvent<HTMLElement>) => {
  event.stopPropagation();
  event.preventDefault();
};

export const getMarketplaceBrand = (href: string): MarketplaceBrand | null => {
  const kind = getMarketplaceUrlKind(href);

  switch (kind) {
    case "manifold.listing":
      return { displayName: "Manifold", logoSrc: "/manifold.png" };
    case "superrare.artwork":
      return { displayName: "SuperRare", logoSrc: "/superrare-icon.png" };
    case "foundation.mint":
      return { displayName: "Foundation", logoSrc: "/foundation.png" };
    case "gammaio.collection":
    case "gammaio.collection-token":
    case "gammaio.inscription":
    case "gammaio.ordinal":
    case "gammaio.ordinal-inscription":
    case "gammaio.ordinal-collection-inscription":
    case "gammaio.ordinal-print-details":
    case "gammaio.stacks-nft":
      return { displayName: "Gamma.io", logoSrc: "/gammaio.jpg" };
    case "opensea.item":
    case "opensea.asset":
      return { displayName: "OpenSea", logoSrc: "/opensea.png" };
    case "transient.nft":
    case "transient.mint":
      return { displayName: "Transient", logoSrc: "/transient.png" };
    case null:
      return null;
  }
};

export const buildMarketplaceCtaLabel = ({
  normalizedPrice,
  locale = DEFAULT_LOCALE,
  marketplaceBrand,
}: BuildMarketplaceCtaLabelParams): string => {
  const hasPrice = normalizedPrice.length > 0;

  if (hasPrice) {
    if (marketplaceBrand) {
      return t(locale, "waves.linkPreview.marketplace.openPrice", {
        marketplace: marketplaceBrand.displayName,
        price: normalizedPrice,
      });
    }

    return t(locale, "waves.linkPreview.marketplace.openListingPrice", {
      price: normalizedPrice,
    });
  }

  if (marketplaceBrand) {
    return t(locale, "waves.linkPreview.marketplace.open", {
      marketplace: marketplaceBrand.displayName,
    });
  }

  return t(locale, "waves.linkPreview.marketplace.openListing");
};
