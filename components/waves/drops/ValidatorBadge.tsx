"use client";

import React, { useId } from "react";
import { Tooltip } from "react-tooltip";
import type { AuthorBadgeSize } from "@/components/common/profile/AuthorBadgeButton";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { formatValidatorSinceDate } from "@/helpers/validator-badge.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

// The same box as AuthorBadgeButton, so the hexagon lines up with the round
// badges beside it.
const SIZE_CLASSES: Record<AuthorBadgeSize, string> = {
  default: "tw-size-5",
  compact: "tw-size-[18px]",
};

// The pointer can move onto the tooltip, so it must take pointer events.
const VALIDATOR_TOOLTIP_STYLES = {
  ...TOOLTIP_STYLES,
  pointerEvents: "auto",
} as const;

interface ValidatorBadgeProps {
  /** `validator_since` from the API: 00:00 UTC of the first validator day. */
  readonly validatorSince: number;
  readonly tooltipId?: string | undefined;
  readonly size?: AuthorBadgeSize | undefined;
}

export const ValidatorBadge: React.FC<ValidatorBadgeProps> = ({
  validatorSince,
  tooltipId = "validator-badge",
  size = "default",
}) => {
  const locale = useBrowserLocale();
  const id = useId();
  const uniqueTooltipId = `${tooltipId}-${id}`;
  // Each badge needs its own gradient id: two SVGs on one page must not
  // share one.
  const gradientId = `validator-badge-fill-${id}`;

  const label = t(locale, "drops.validatorBadge.label", {
    date: formatValidatorSinceDate(locale, validatorSince),
  });
  const gradientUrl = `url(#${gradientId})`;

  return (
    <>
      {/* Not a control: it takes focus only so keyboard users can read the
          tooltip that pointer users get on hover. A tap shows it on touch. */}
      <span
        role="img"
        aria-label={label}
        tabIndex={0}
        data-tooltip-id={uniqueTooltipId}
        className={`tw-relative tw-inline-flex tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-full focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${SIZE_CLASSES[size]}`}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          focusable="false"
          className="tw-size-full"
        >
          <defs>
            <linearGradient
              id={gradientId}
              x1="12"
              y1="1"
              x2="12"
              y2="23"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#A78BFA" />
              <stop offset="1" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <path
            d="M12 2.25 20.44 7.13v9.74L12 21.75 3.56 16.87V7.13Z"
            fill={gradientUrl}
            stroke={gradientUrl}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M12 5.6 17.54 8.8v6.4L12 18.4 6.46 15.2V8.8Z"
            fill="#fff"
            fillOpacity=".12"
            stroke="#DDD6FE"
            strokeOpacity=".75"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <path
            d="m8.6 12.2 2.4 2.4 4.5-4.9"
            fill="none"
            stroke="#fff"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>

      <Tooltip
        id={uniqueTooltipId}
        place="top"
        positionStrategy="fixed"
        offset={8}
        opacity={1}
        style={VALIDATOR_TOOLTIP_STYLES}
        clickable
        openEvents={{ mouseenter: true, focus: true, click: true }}
        closeEvents={{ mouseleave: true, blur: true }}
        globalCloseEvents={{
          escape: true,
          scroll: true,
          clickOutsideAnchor: true,
        }}
      >
        <span className="tw-text-xs">{label}</span>
      </Tooltip>
    </>
  );
};
