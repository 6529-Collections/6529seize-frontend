"use client";

import { DEFAULT_MARKETPLACE_TITLE_KEY } from "./marketplace/MarketplaceItemPreviewCard.constants";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import type { KeyboardEvent, MouseEvent } from "react";

import { useLinkPreviewVariant } from "./LinkPreviewContext";
import { LinkPreviewCardLayout } from "./OpenGraphPreview";
import MarketplaceCompactCta from "./marketplace/MarketplaceCompactCta";
import MarketplaceDataHealthIcon from "./marketplace/MarketplaceDataHealthIcon";
import MarketplaceFullFooter from "./marketplace/MarketplaceFullFooter";
import { marketplaceRequest } from "./marketplace/marketplaceFallback";
import { contractReference } from "@/components/nft-image/utils/ethereum-source";
import MarketplaceItemPreviewMediaLink from "./marketplace/MarketplaceItemPreviewMediaLink";
import type { MarketplaceItemPreviewCardProps } from "./marketplace/MarketplaceItemPreviewCard.types";
import {
  buildMarketplaceCtaLabel,
  getMarketplaceBrand,
  resolvePreviewHref,
} from "./marketplace/MarketplaceItemPreviewCard.utils";
import MarketplaceOverlayActionButtons from "./marketplace/MarketplaceOverlayActionButtons";
import { getMarketplaceContainerClass } from "./marketplace/previewLayout";

const normalizeSpaceSeparatedText = (value: string): string =>
  value.trim().replace(/\s+/g, " ");

const isInteractiveElement = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest("a, button, input, textarea, select, [role='button']") !==
    null;

const openResolvedHref = (
  resolvedPreviewHref: ReturnType<typeof resolvePreviewHref>
): void => {
  if (resolvedPreviewHref.target === "_blank") {
    globalThis.window.open(
      resolvedPreviewHref.href,
      "_blank",
      "noopener,noreferrer"
    );
    return;
  }

  globalThis.window.location.assign(resolvedPreviewHref.href);
};

const buildDisplayPriceParts = ({
  price,
  priceCurrency,
}: {
  readonly price: string;
  readonly priceCurrency: string;
}) => {
  if (price.length === 0) {
    return {
      priceValueText: "",
      priceCurrencyText: "",
      ariaPriceText: "",
    };
  }

  let priceValueText = price;
  if (priceCurrency.length > 0) {
    const tokens = price.split(" ");
    const lastToken = tokens[tokens.length - 1];

    if (
      typeof lastToken === "string" &&
      tokens.length > 1 &&
      lastToken.toUpperCase() === priceCurrency.toUpperCase()
    ) {
      const strippedPrice = tokens.slice(0, -1).join(" ").trim();
      if (strippedPrice.length > 0) {
        priceValueText = strippedPrice;
      }
    }
  }

  const ariaPriceText =
    priceCurrency.length > 0
      ? `${priceValueText} ${priceCurrency}`
      : priceValueText;

  return {
    priceValueText,
    priceCurrencyText: priceCurrency,
    ariaPriceText,
  };
};

export default function MarketplaceItemPreviewCard({
  href,
  mediaUrl,
  mediaMimeType,
  price,
  priceCurrency,
  title,
  dataHealth,
  compact = false,
  hideActions = false,
}: MarketplaceItemPreviewCardProps) {
  const locale = useBrowserLocale();
  const variant = useLinkPreviewVariant();
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const resolvedPreviewHref = resolvePreviewHref(href);
  const normalizedPrice =
    typeof price === "string" ? normalizeSpaceSeparatedText(price) : "";
  const normalizedPriceCurrency =
    typeof priceCurrency === "string"
      ? normalizeSpaceSeparatedText(priceCurrency)
      : "";
  const { priceValueText, priceCurrencyText, ariaPriceText } =
    buildDisplayPriceParts({
      price: normalizedPrice,
      priceCurrency: normalizedPriceCurrency,
    });
  const normalizedTitle = typeof title === "string" ? title.trim() : "";
  const hasPrice = priceValueText.length > 0;
  const hasTitle = normalizedTitle.length > 0;
  const displayTitle = hasTitle
    ? normalizedTitle
    : t(locale, DEFAULT_MARKETPLACE_TITLE_KEY);
  const marketplaceBrand = getMarketplaceBrand(href);
  const ctaAriaLabel = buildMarketplaceCtaLabel({
    locale,
    normalizedPrice: hideNftPurchasing ? "" : ariaPriceText,
    marketplaceBrand,
  });
  const shouldShowDataHealthIcon =
    dataHealth !== undefined && dataHealth.state !== "fresh";
  const handleCardClick = (event: MouseEvent<HTMLDivElement>) => {
    if (isInteractiveElement(event.target)) {
      return;
    }

    openResolvedHref(resolvedPreviewHref);
  };
  const handleCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isInteractiveElement(event.target)) {
      return;
    }

    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();
    openResolvedHref(resolvedPreviewHref);
  };
  // The Ethereum preview button and the existing marketplace CTA are siblings.
  // A second link role on the outer card would contain the preview button.
  const sharedCardProps =
    contractReference(mediaUrl) &&
    marketplaceRequest(resolvedPreviewHref.href, mediaUrl, mediaMimeType)
      ? {}
      : ({
          role: "link",
          tabIndex: 0,
          onClick: handleCardClick,
          onKeyDown: handleCardKeyDown,
          "aria-label": ctaAriaLabel,
        } as const);

  if (compact) {
    return (
      <LinkPreviewCardLayout href={href} variant={variant} hideActions>
        <div
          {...sharedCardProps}
          className={`${getMarketplaceContainerClass(variant, compact)} tw-relative focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400`}
          data-testid="manifold-item-card"
        >
          {shouldShowDataHealthIcon && (
            <MarketplaceDataHealthIcon dataHealth={dataHealth} />
          )}
          <MarketplaceItemPreviewMediaLink
            mediaMimeType={mediaMimeType}
            mediaUrl={mediaUrl}
            resolvedPreviewHref={resolvedPreviewHref}
          />
          {!hideNftPurchasing && (
            <MarketplaceCompactCta
              locale={locale}
              resolvedPreviewHref={resolvedPreviewHref}
              ctaAriaLabel={ctaAriaLabel}
              hideActions={hideActions}
              hasPrice={hasPrice}
              priceValueText={priceValueText}
              priceCurrencyText={priceCurrencyText || undefined}
              marketplaceBrand={marketplaceBrand}
            />
          )}
          {!hideActions && (
            <MarketplaceOverlayActionButtons
              href={href}
              resolvedPreviewHref={resolvedPreviewHref}
            />
          )}
        </div>
      </LinkPreviewCardLayout>
    );
  }

  return (
    <LinkPreviewCardLayout href={href} variant={variant} hideActions>
      <div
        {...sharedCardProps}
        className={`${getMarketplaceContainerClass(variant, compact)} tw-relative focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400`}
        data-testid="manifold-item-card"
      >
        {shouldShowDataHealthIcon && (
          <MarketplaceDataHealthIcon dataHealth={dataHealth} />
        )}
        <MarketplaceItemPreviewMediaLink
          mediaMimeType={mediaMimeType}
          mediaUrl={mediaUrl}
          resolvedPreviewHref={resolvedPreviewHref}
        />
        <MarketplaceFullFooter
          locale={locale}
          href={href}
          resolvedPreviewHref={resolvedPreviewHref}
          displayTitle={displayTitle}
          ctaAriaLabel={ctaAriaLabel}
          hideActions={hideActions}
          hidePriceAction={hideNftPurchasing}
          hasPrice={hasPrice}
          priceValueText={priceValueText}
          priceCurrencyText={priceCurrencyText || undefined}
          marketplaceBrand={marketplaceBrand}
        />
      </div>
    </LinkPreviewCardLayout>
  );
}
