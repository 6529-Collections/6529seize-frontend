import { useEffect, useRef, useState, type MouseEvent } from "react";
import { CheckIcon } from "@heroicons/react/24/outline";
import CopyIcon from "@/components/utils/icons/CopyIcon";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

import { stopPropagation } from "./MarketplaceItemPreviewCard.utils";

interface MarketplaceCopyListingButtonProps {
  readonly href: string;
  readonly className: string;
  readonly testId?: string | undefined;
  readonly variant?: "listing" | "link" | undefined;
}

export default function MarketplaceCopyListingButton({
  href,
  className,
  testId,
  variant = "listing",
}: MarketplaceCopyListingButtonProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  useEffect(() => () => clearTimeout(resetTimer.current), []);
  const locale = useBrowserLocale();
  const copyLabel =
    variant === "link"
      ? "drop.media.linkFallback.copyLink"
      : "drop.media.linkFallback.copyListing";
  const copiedLabel =
    variant === "link"
      ? "drop.media.linkFallback.linkCopied"
      : "drop.media.linkFallback.listingCopied";
  const linkIcon = copied ? (
    <CheckIcon
      className="tw-size-5 tw-text-emerald-400"
      aria-hidden="true"
      data-testid="marketplace-copy-confirmation"
    />
  ) : (
    <CopyIcon />
  );

  const copyToClipboard = (event: MouseEvent<HTMLButtonElement>) => {
    stopPropagation(event);
    void navigator.clipboard
      .writeText(href)
      .then(() => {
        setCopied(true);
        clearTimeout(resetTimer.current);
        resetTimer.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        // Ignore clipboard write failures (e.g. missing permissions).
      });
  };

  return (
    <>
      <button
        type="button"
        data-testid={testId}
        className={className}
        aria-label={t(locale, copyLabel)}
        onClick={copyToClipboard}
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
      >
        {variant === "link" ? (
          linkIcon
        ) : (
          <svg
            className="tw-size-3.5 tw-flex-shrink-0"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="1.5"
            stroke={copied ? "#34d399" : "currentColor"}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"
            />
          </svg>
        )}
      </button>
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="tw-sr-only"
      >
        {copied ? t(locale, copiedLabel) : ""}
      </span>
    </>
  );
}
