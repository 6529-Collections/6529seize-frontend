"use client";

import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Tooltip } from "react-tooltip";

export default function MintingTodayLabel({
  tokenId,
  locale,
  className = "",
  showIndicator = false,
}: {
  readonly tokenId: number;
  readonly locale: ReturnType<typeof useBrowserLocale>;
  readonly className?: string | undefined;
  readonly showIndicator?: boolean;
}) {
  const tooltipId = `minting-today-${tokenId}`;

  return (
    <>
      <button
        type="button"
        className={`tw-inline-flex tw-min-h-6 tw-items-center tw-gap-1 tw-whitespace-nowrap tw-rounded-sm tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${className}`}
        data-tooltip-id={tooltipId}
        aria-describedby={tooltipId}
      >
        {showIndicator && (
          <span
            aria-hidden="true"
            className="tw-relative tw-mr-1 tw-inline-flex tw-size-2 tw-shrink-0 tw-items-center tw-justify-center"
          >
            <span className="tw-absolute tw-size-3.5 tw-animate-ping tw-rounded-full tw-bg-primary-300 tw-opacity-30 motion-reduce:tw-animate-none" />
            <span className="tw-relative tw-size-2 tw-rounded-full tw-bg-primary-300" />
          </span>
        )}
        {t(locale, "profile.subscriptions.mintingToday.label")}
        <FontAwesomeIcon
          icon={faInfoCircle}
          className={
            showIndicator ? "tw-size-[13px] tw-opacity-75" : "tw-size-4"
          }
          aria-hidden="true"
        />
      </button>
      <Tooltip
        id={tooltipId}
        openEvents={{ mouseover: true, focus: true, click: true }}
        globalCloseEvents={{ escape: true, clickOutsideAnchor: true }}
        place="top"
        positionStrategy="fixed"
        offset={8}
        delayShow={250}
        opacity={1}
        style={TOOLTIP_STYLES}
      >
        <span
          className={showIndicator ? "tw-text-meta tw-font-normal" : undefined}
        >
          {t(locale, "profile.subscriptions.mintingToday.tooltip")}
        </span>
      </Tooltip>
    </>
  );
}
