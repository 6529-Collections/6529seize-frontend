"use client";

import IconButton from "@/components/utils/button/IconButton";

import { ShareIcon } from "@heroicons/react/24/outline";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { isSupportedLocale, normalizeLocale } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";
import ArtworkShareDialog from "./ArtworkShareDialog";
import type { ArtworkShareDetails } from "./artworkShare";

function resolveExplicitLocale(
  searchParams: Pick<URLSearchParams, "get"> | null | undefined
) {
  const explicitLocale = searchParams?.get("locale");
  return isSupportedLocale(explicitLocale)
    ? normalizeLocale(explicitLocale)
    : undefined;
}

export default function ArtworkShareButton({
  artwork,
}: {
  readonly artwork: ArtworkShareDetails;
}) {
  const override = resolveExplicitLocale(useSearchParams());
  const preferredLocale = useBrowserLocale("artworkShare", override);
  const hasHydrated = useHasHydrated();
  const locale = getMessageLocale(preferredLocale, "artworkShare.title");
  const [isOpen, setIsOpen] = useState(false);
  const title = t(locale, "artworkShare.title");
  return (
    <div className="tailwind-scope tw-inline-flex tw-shrink-0">
      <IconButton
        type="button"
        disabled={!hasHydrated}
        size={36}
        variant="ghost"
        shape="compact"
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen(true);
        }}
        aria-label={title}
        title={title}
        lang={locale}
        aria-haspopup="dialog"
        data-testid="artwork-share-trigger"
      >
        <ShareIcon className="tw-size-4" aria-hidden="true" />
      </IconButton>
      {isOpen && (
        <ArtworkShareDialog
          key={`${artwork.kind}-${artwork.tokenId}`}
          artwork={artwork}
          locale={locale}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
