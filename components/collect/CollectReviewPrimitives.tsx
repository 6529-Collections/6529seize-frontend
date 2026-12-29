"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { formatCollectReviewWei } from "./collect-review-amounts";
import {
  compactCollectReviewAmount,
  formatCollectReviewCap,
} from "./collect-review-presentation";

export function CollectReviewAmountRow({
  label,
  children,
  prominent = false,
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly prominent?: boolean;
}) {
  return (
    <div
      className={
        prominent
          ? "tw-grid tw-grid-cols-[minmax(0,1fr)_minmax(0,2fr)] tw-items-baseline tw-gap-x-3 tw-gap-y-1"
          : "tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-4 tw-gap-y-1"
      }
    >
      <dt
        className={
          prominent
            ? "tw-text-sm tw-font-medium tw-text-iron-100"
            : "tw-text-[13px] tw-text-iron-400"
        }
      >
        {label}
      </dt>
      <dd
        className={`tw-m-0 tw-min-w-0 tw-max-w-full tw-text-right tw-tabular-nums tw-text-iron-100 [overflow-wrap:anywhere] ${prominent ? "tw-text-[22px] tw-font-medium tw-leading-tight tw-tracking-tight min-[380px]:tw-text-2xl" : "tw-text-sm tw-font-normal"}`}
      >
        {children}
      </dd>
    </div>
  );
}

export function CollectReviewMoney({
  wei,
  currency,
  cap = false,
  capDecimals = 8,
  compact = false,
}: {
  readonly wei: string;
  readonly currency: "ETH" | "WETH";
  readonly cap?: boolean;
  readonly capDecimals?: number;
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  const display =
    compact && !cap ? compactCollectReviewAmount(locale, wei) : null;
  return (
    <span className="tw-tabular-nums">
      {cap && (
        <>
          <span className="tw-sr-only">
            {t(locale, "collect.review.atMost")}{" "}
          </span>
          <span aria-hidden="true" className="tw-mr-1 tw-text-iron-400">
            ≤
          </span>
        </>
      )}
      {display?.approximate && (
        <>
          <span className="tw-sr-only">
            {t(locale, "collect.checkout.approximate")}{" "}
          </span>
          <span aria-hidden="true" className="tw-mr-1 tw-text-iron-400">
            ≈
          </span>
        </>
      )}
      {cap
        ? formatCollectReviewCap(locale, wei, capDecimals)
        : (display?.text ?? formatCollectReviewWei(locale, wei))}{" "}
      <span className="tw-text-xs tw-font-normal tw-text-iron-400">
        {currency}
      </span>
    </span>
  );
}

export const collectDisclosureOpenClassName =
  "[&[open]>summary>svg]:tw-rotate-180";

export function CollectDisclosureSummary({
  children,
  className,
  spread = false,
  ...props
}: ComponentPropsWithoutRef<"summary"> & { readonly spread?: boolean }) {
  return (
    <summary
      {...props}
      className={clsx(
        "tw-flex tw-min-h-11 tw-list-none tw-items-center [&::-webkit-details-marker]:tw-hidden",
        spread ? "tw-justify-between tw-gap-3" : "tw-gap-2",
        className
      )}
    >
      {children}
      <ChevronDownIcon aria-hidden="true" className="tw-size-3.5 tw-shrink-0" />
    </summary>
  );
}

export function CollectReviewDisclosure({
  label,
  children,
  nested = false,
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly nested?: boolean;
}) {
  return (
    <details
      className={clsx(
        "tw-min-w-0",
        collectDisclosureOpenClassName,
        !nested &&
          "tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10"
      )}
    >
      <CollectDisclosureSummary
        spread
        className={`tw-cursor-pointer tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${nested ? "tw-py-2 tw-text-xs tw-text-primary-300" : "tw-py-4 tw-text-sm tw-font-medium tw-text-iron-200"}`}
      >
        {label}
      </CollectDisclosureSummary>
      <div
        className={
          nested
            ? "tw-space-y-3 tw-rounded-lg tw-bg-white/[0.03] tw-p-3"
            : "tw-space-y-4 tw-pb-4"
        }
      >
        {children}
      </div>
    </details>
  );
}
