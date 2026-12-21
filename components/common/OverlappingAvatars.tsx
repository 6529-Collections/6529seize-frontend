"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { getScaledResolvedImageUri, ImageScale } from "@/helpers/image.helpers";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import Image from "next/image";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "react-tooltip";
import { useGatewayImageLoadState } from "@/components/common/image/useGatewayImageLoadState";

interface OverlappingAvatarItem {
  readonly key: string;
  readonly pfpUrl: string | null;
  readonly href?: string;
  readonly ariaLabel?: string;
  readonly fallback?: string;
  readonly title?: string;
  readonly tooltipContent?: ReactNode;
}

interface OverlappingAvatarsProps {
  readonly items: OverlappingAvatarItem[];
  readonly maxCount?: number;
  readonly size?: "xs" | "sm" | "md";
  readonly overlapClass?: string;
  readonly ringClassName?: string;
  readonly onItemClick?: (
    e: MouseEvent<HTMLAnchorElement>,
    item: OverlappingAvatarItem
  ) => void;
}

const SIZE_CLASS = {
  xs: "tw-h-5 tw-w-5",
  sm: "tw-h-6 tw-w-6",
  md: "tw-h-7 tw-w-7",
} as const;

function AvatarContent({
  pfpUrl,
  ariaLabel,
  fallback,
  avatarRing,
}: {
  readonly pfpUrl: string | null;
  readonly ariaLabel?: string | undefined;
  readonly fallback?: string | undefined;
  readonly avatarRing: string;
}) {
  const locale = useBrowserLocale();
  const { activeSrc, isPlaceholder, unoptimized, handleError } =
    useGatewayImageLoadState(pfpUrl);

  if (isPlaceholder || activeSrc === null) {
    return (
      <span
        role="img"
        aria-label={ariaLabel ?? t(locale, "common.controls.profileLabel")}
        className={`tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center ${avatarRing}`}
      >
        <span className="tw-text-[0.625rem] tw-font-semibold tw-text-iron-300">
          {fallback ?? "?"}
        </span>
      </span>
    );
  }

  return (
    <Image
      key={`${activeSrc}-${unoptimized ? "unoptimized" : "optimized"}`}
      src={getScaledResolvedImageUri(activeSrc, ImageScale.W_AUTO_H_50)}
      alt={ariaLabel ?? t(locale, "common.controls.profileLabel")}
      fill
      sizes="28px"
      unoptimized={unoptimized}
      onError={handleError}
      className={`tw-rounded-full tw-object-cover ${avatarRing}`}
    />
  );
}

export default function OverlappingAvatars({
  items,
  maxCount = 5,
  size = "md",
  overlapClass = "-tw-space-x-2",
  ringClassName = "tw-ring-black",
  onItemClick,
}: OverlappingAvatarsProps) {
  const baseId = useId();
  const isTouchDevice = useIsTouchDevice();
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const slice = items.slice(0, maxCount);
  const sizeClass = SIZE_CLASS[size];
  const avatarRing = `tw-rounded-full tw-bg-iron-700 tw-ring-[1.5px] ${ringClassName} tw-object-cover`;
  const wrapperHover =
    "tw-transition-transform tw-duration-200 tw-ease-out hover:tw-scale-110 hover:!tw-z-[100]";

  return (
    <span
      className={`tw-flex tw-items-center tw-overflow-visible ${overlapClass}`}
    >
      {slice.map((item, index) => {
        let transformOrigin: string;
        if (index === 0) transformOrigin = "left center";
        else if (index === slice.length - 1) transformOrigin = "right center";
        else transformOrigin = "center center";

        const content = (
          <AvatarContent
            pfpUrl={item.pfpUrl}
            ariaLabel={item.ariaLabel}
            fallback={item.fallback}
            avatarRing={avatarRing}
          />
        );

        const showTooltip =
          !isTouchDevice && item.title !== undefined && item.title !== "";
        const tooltipId = showTooltip ? `${baseId}-${index}` : undefined;
        const wrapper = (
          <span
            key={item.key}
            className={`tw-relative tw-flex-shrink-0 tw-overflow-visible ${sizeClass} ${wrapperHover}`}
            style={{
              zIndex: slice.length - index,
              transformOrigin,
            }}
            {...(tooltipId !== undefined && { "data-tooltip-id": tooltipId })}
          >
            {content}
          </span>
        );

        const anchor = item.href ? (
          <Link
            key={item.key}
            href={item.href}
            className="tw-m-0 tw-inline-flex tw-border-none tw-bg-transparent tw-p-0 tw-no-underline"
            aria-label={item.ariaLabel}
            onClick={(e) => onItemClick?.(e, item)}
          >
            {wrapper}
          </Link>
        ) : (
          wrapper
        );

        if (showTooltip && tooltipId !== undefined) {
          return (
            <span key={item.key} className="tw-inline-flex">
              {anchor}
              {hydrated &&
                createPortal(
                  <Tooltip
                    id={tooltipId}
                    place="top"
                    positionStrategy="fixed"
                    delayShow={250}
                    style={TOOLTIP_STYLES}
                  >
                    {item.tooltipContent ?? item.title}
                  </Tooltip>,
                  document.body
                )}
            </span>
          );
        }
        return anchor;
      })}
    </span>
  );
}
