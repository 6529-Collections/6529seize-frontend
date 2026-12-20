"use client";

import styles from "@/components/nft-image/NFTImage.module.css";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export type NFTImageBalanceBadgeState =
  | "seized"
  | "unseized"
  | "loading"
  | "error";

export type NFTImageBalanceBadgeVariant = "default" | "compact";
export type NFTImageBalanceBadgeSize = "sm" | "md";

interface Props {
  readonly state: NFTImageBalanceBadgeState;
  readonly balance?: number | undefined;
  readonly height: 300 | 650 | "full";
  readonly inline?: boolean | undefined;
  readonly size?: NFTImageBalanceBadgeSize | undefined;
  readonly variant?: NFTImageBalanceBadgeVariant | undefined;
}

const COMPACT_BASE_CLASS =
  "tw-min-h-min tw-max-w-full tw-items-center tw-whitespace-normal tw-break-words tw-py-0.5 tw-rounded-md tw-border tw-border-solid tw-font-medium tw-uppercase tw-leading-snug";

const COMPACT_SIZE_CLASSES: Record<NFTImageBalanceBadgeSize, string> = {
  sm: "tw-h-6 tw-px-2 tw-text-[0.625rem] tw-tracking-[0.06em] max-sm:tw-px-[4px]",
  md: "tw-h-7 tw-px-3 tw-text-[0.65625rem] tw-tracking-[0.08em]",
};

const COMPACT_STATE_CLASSES: Record<NFTImageBalanceBadgeState, string> = {
  seized:
    "tw-border-primary-400/25 tw-bg-primary-400/[0.035] tw-text-primary-300/90",
  unseized: "tw-border-iron-800 tw-bg-white/[0.025] tw-text-iron-400",
  loading: "tw-border-iron-800 tw-bg-white/[0.025] tw-text-iron-400",
  error: "tw-border-amber-300/35 tw-text-amber-200",
};

const COMPACT_SEIZED_QUANTITY_CLASS =
  "tw-min-w-0 tw-max-w-full tw-text-primary-300/90 tw-tracking-normal";

function getNFTImageBalanceLabel(
  locale: MessageLocale,
  state: NFTImageBalanceBadgeState,
  balance = 0
) {
  switch (state) {
    case "seized":
      return t(locale, "home.nowMinting.stats.balance.seized", {
        count: formatNumber(locale, balance, { useGrouping: false }),
      });
    case "unseized":
      return t(locale, "home.nowMinting.stats.balance.unseized");
    case "loading":
      return "...";
    case "error":
      return t(locale, "theMemes.detail.art.values.notAvailable");
  }
}

export default function NFTImageBalanceBadge({
  state,
  balance,
  height,
  inline = false,
  size = "md",
  variant = "default",
}: Props) {
  const locale = useBrowserLocale();
  const label = getNFTImageBalanceLabel(locale, state, balance);

  if (variant === "compact") {
    // Keep the localized multiplier and count together when the badge wraps.
    const quantityStart = label.lastIndexOf(" ") + 1;
    if (state === "seized" && quantityStart > 0) {
      return (
        <span
          role="group"
          aria-label={label}
          className={`${COMPACT_BASE_CLASS} ${COMPACT_SIZE_CLASSES[size]} ${COMPACT_STATE_CLASSES[state]} tw-inline-flex tw-flex-wrap tw-gap-1`}
        >
          <span aria-hidden="true" className="tw-min-w-0">
            {label.slice(0, quantityStart)}
          </span>
          <span aria-hidden="true" className={COMPACT_SEIZED_QUANTITY_CLASS}>
            {label.slice(quantityStart)}
          </span>
        </span>
      );
    }

    return (
      <span
        className={`${COMPACT_BASE_CLASS} ${COMPACT_SIZE_CLASSES[size]} ${COMPACT_STATE_CLASSES[state]} tw-inline-grid tw-grid-cols-1`}
      >
        {label}
      </span>
    );
  }

  if (inline) {
    return <span className={styles["balanceInline"]}>{label}</span>;
  }

  return (
    <span
      className={`${styles["balance"]} ${
        height === 650 ? styles["balanceBigger"] : ""
      } `}
    >
      {label}
    </span>
  );
}
