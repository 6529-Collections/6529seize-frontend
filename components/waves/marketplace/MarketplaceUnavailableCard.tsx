"use client";

import EthereumArtwork from "@/components/nft-image/EthereumArtwork";
import { LinkIcon } from "@heroicons/react/24/outline";
import Link from "next/link";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { asNonEmptyString } from "@/lib/text/nonEmptyString";
import { useLinkPreviewVariant } from "../LinkPreviewContext";
import { LinkPreviewCardLayout } from "../OpenGraphPreview";
import type { MarketplaceTypePreviewProps } from "./common";
import MarketplaceCopyListingButton from "./MarketplaceCopyListingButton";
import MarketplaceExternalOpenIcon from "./MarketplaceExternalOpenIcon";
import { resolvePreviewHref } from "./MarketplaceItemPreviewCard.utils";
import { getMarketplaceFallback, shortenContract } from "./marketplaceFallback";
import { getMarketplaceContainerClass } from "./previewLayout";

interface MarketplaceUnavailableCardProps extends MarketplaceTypePreviewProps {
  readonly title?: string | undefined;
}

const ACTION_CLASS =
  "tw-inline-flex tw-h-11 tw-shrink-0 tw-items-center tw-justify-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/15 tw-bg-black/30 tw-text-sm tw-font-medium tw-text-iron-100 tw-no-underline tw-transition-colors hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";

export default function MarketplaceUnavailableCard({
  href,
  compact = false,
  title,
}: MarketplaceUnavailableCardProps) {
  const variant = useLinkPreviewVariant();
  const locale = useBrowserLocale();
  const fallback = getMarketplaceFallback(href);
  const knownTitle = asNonEmptyString(title);
  let displayTitle =
    knownTitle ??
    fallback.marketplace ??
    t(locale, "drop.media.linkFallback.linkLabel");
  if (!knownTitle && fallback.tokenId && fallback.marketplace) {
    displayTitle = t(locale, "drop.media.linkFallback.tokenTitle", {
      marketplace: fallback.marketplace,
      tokenId: fallback.tokenId,
    });
  }
  const destination = fallback.href ? resolvePreviewHref(fallback.href) : null;
  const openLabel = t(locale, "drop.media.linkFallback.openLink");
  const openAria = t(
    locale,
    destination?.target === "_blank"
      ? "drop.media.linkFallback.openExternalAria"
      : "drop.media.linkFallback.openAria",
    { title: displayTitle }
  );
  const unavailable = (
    <p className="tw-m-0 tw-mt-2 tw-text-xs tw-leading-5 tw-text-iron-400">
      {t(locale, "drop.media.previewUnavailable")}
    </p>
  );
  const padding = compact ? "tw-p-3" : "tw-p-4";
  const compactBorder = compact
    ? "tw-border tw-border-solid tw-border-white/10"
    : "";

  return (
    <LinkPreviewCardLayout href={href} variant={variant} hideActions>
      <div
        className={`${getMarketplaceContainerClass(variant, compact)} ${compactBorder} ${padding} tw-min-w-0 tw-@container/marketplace-fallback`}
        data-testid="marketplace-preview-unavailable"
      >
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4 @[36rem]/marketplace-fallback:tw-flex-row @[36rem]/marketplace-fallback:tw-items-center">
          <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-start tw-gap-3">
            <div
              aria-hidden="true"
              className="tw-flex tw-size-10 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-bg-iron-800/60 tw-text-iron-300"
            >
              <LinkIcon className="tw-size-5" />
            </div>
            <div className="tw-min-w-0 tw-flex-1">
              <p
                className="tw-m-0 tw-line-clamp-2 tw-break-words tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50"
                data-testid="marketplace-fallback-title"
              >
                {displayTitle}
              </p>
              {fallback.contract && (
                <p
                  className="tw-m-0 tw-mt-1 tw-break-words tw-text-sm tw-leading-5 tw-text-iron-300"
                  title={fallback.contract}
                >
                  {t(locale, "drop.media.linkFallback.identity", {
                    chain: t(locale, "drop.media.linkFallback.chain.ethereum"),
                    contract: shortenContract(fallback.contract),
                  })}
                </p>
              )}
              <p
                className="tw-m-0 tw-mt-1 tw-truncate tw-text-sm tw-leading-5 tw-text-iron-300"
                title={fallback.href ?? undefined}
              >
                <span aria-hidden="true">{fallback.displayUrl}</span>
                <span className="tw-sr-only">
                  {fallback.href ?? fallback.displayUrl}
                </span>
              </p>
              {fallback.contract && fallback.tokenId ? (
                <EthereumArtwork
                  passive
                  request={{
                    contract: fallback.contract,
                    token: fallback.tokenId,
                    field: "image",
                    uri: "",
                  }}
                  label={displayTitle}
                  fallback={unavailable}
                />
              ) : (
                unavailable
              )}
            </div>
          </div>
          <div
            className="tw-flex tw-shrink-0 tw-items-center tw-gap-2 tw-self-end @[36rem]/marketplace-fallback:tw-self-auto"
            data-testid="marketplace-preview-unavailable-actions"
          >
            <MarketplaceCopyListingButton
              href={href}
              variant="link"
              className={`${ACTION_CLASS} tw-w-11`}
              testId="marketplace-fallback-copy"
            />
            {destination && (
              <Link
                href={destination.href}
                target={destination.target}
                rel={destination.rel}
                prefetch={false}
                className={`${ACTION_CLASS} tw-px-3`}
                aria-label={openAria}
              >
                {openLabel}
                <MarketplaceExternalOpenIcon className="tw-size-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </LinkPreviewCardLayout>
  );
}
