"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { useQuery } from "@tanstack/react-query";

import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { fetchLinkPreview } from "@/services/api/link-preview-api";
import { fetchNftLink } from "@/services/api/nft-link-api";
import { getMarketplaceUrlKind } from "./urlKind";
import {
  deriveMarketplaceDataHealth,
  fromNftLink,
  mergeOpenGraphFallback,
  needsOpenGraphFallback,
  type MarketplacePreviewMode,
  type MarketplacePreviewState,
} from "./common";

interface UseMarketplacePreviewStateParams {
  readonly href: string;
  readonly mode?: MarketplacePreviewMode | undefined;
}

const MARKETPLACE_PREVIEW_STALE_TIME_MS = 5 * 60 * 1000;

const toError = (value: unknown, fallbackMessage: string): Error =>
  value instanceof Error ? value : new Error(fallbackMessage);

const toNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const useMarketplacePreviewState = ({
  href,
  mode = "default",
}: UseMarketplacePreviewStateParams): MarketplacePreviewState => {
  const normalizedHref = href.trim();
  const hasHref = normalizedHref.length > 0;
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();

  const marketplacePreviewQuery = useQuery({
    queryKey: [QueryKey.MARKETPLACE_PREVIEW, { href: normalizedHref, mode }],
    queryFn: async () => {
      let preview = fromNftLink({ href: normalizedHref });

      try {
        const nftLinkResponse = await fetchNftLink(normalizedHref);
        preview = fromNftLink({
          href: normalizedHref,
          response: nftLinkResponse,
        });
      } catch {
        // Ignore nft-link errors and continue with open-graph fallback.
      }

      if (
        getMarketplaceUrlKind(normalizedHref) === "foundation.mint" ||
        !needsOpenGraphFallback(preview)
      ) {
        return preview;
      }

      try {
        const linkPreview = await fetchLinkPreview(normalizedHref);
        return mergeOpenGraphFallback({
          href: normalizedHref,
          mode,
          current: preview,
          linkPreview,
        });
      } catch {
        // Keep any known NFT title even when artwork and page enrichment fail.
        return preview;
      }
    },
    enabled: hasHref,
    staleTime: (query) =>
      query.state.data?.media ? MARKETPLACE_PREVIEW_STALE_TIME_MS : 0,
    retry: false,
  });

  if (!hasHref) {
    return {
      type: "error",
      href,
      error: new Error(
        "A valid URL is required to fetch link preview metadata."
      ),
    };
  }

  if (marketplacePreviewQuery.isPending) {
    return {
      type: "loading",
      href,
    };
  }

  const resolvedMedia = marketplacePreviewQuery.data?.media;

  if (resolvedMedia !== null && resolvedMedia !== undefined) {
    return {
      type: "success",
      href,
      resolvedMedia,
      resolvedPrice: marketplacePreviewQuery.data?.price ?? undefined,
      resolvedPriceCurrency:
        marketplacePreviewQuery.data?.priceCurrency ?? undefined,
      resolvedTitle: toNonEmptyString(marketplacePreviewQuery.data?.title),
      resolvedDataHealth: deriveMarketplaceDataHealth(
        marketplacePreviewQuery.data,
        zone,
        locale
      ),
    };
  }

  const error = marketplacePreviewQuery.error;

  return {
    type: "error",
    href,
    error: toError(error, "Failed to load marketplace preview"),
    resolvedTitle: toNonEmptyString(marketplacePreviewQuery.data?.title),
  };
};
