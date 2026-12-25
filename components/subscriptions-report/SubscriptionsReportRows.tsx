"use client";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/collection-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";

import type { SeasonMintRow } from "@/components/meme-calendar/meme-calendar.helpers";
import {
  displayedSeasonNumberFromIndex,
  formatFullDate,
} from "@/components/meme-calendar/meme-calendar.helpers";
import type { RedeemedSubscriptionCounts } from "@/generated/models/RedeemedSubscriptionCounts";
import type { SubscriptionCounts } from "@/generated/models/SubscriptionCounts";
import { Time } from "@/helpers/time";
import Image from "next/image";
import Link from "next/link";
import { forwardRef, type ReactNode } from "react";
import {
  areMemeTokenIdsEqual,
  getMemeTokenIdLabel,
} from "./SubscriptionsReport.utils";
import { DATA_TABLE_INTERACTIVE_ROW_CLASS_NAME } from "@/components/utils/table/tableStyles";

export const ACTIVE_REPORT_GRID_CLASS_NAME =
  "sm:tw-grid-cols-[minmax(0,2fr)_minmax(5.5rem,1fr)_minmax(5.5rem,1fr)]";
export const STANDARD_REPORT_GRID_CLASS_NAME =
  "sm:tw-grid-cols-[minmax(0,3fr)_minmax(6rem,1fr)]";

const REPORT_ROW_LINK_CLASS_NAME = `tw-grid tw-w-full tw-items-center tw-gap-3 tw-border-b tw-border-x-0 tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 tw-text-iron-100 tw-no-underline tw-transition hover:tw-text-iron-50 hover:tw-no-underline focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-300 sm:tw-gap-4 sm:tw-px-6 ${DATA_TABLE_INTERACTIVE_ROW_CLASS_NAME}`;
const REPORT_ROW_TITLE_CLASS_NAME =
  "tw-text-[13px] tw-font-medium tw-leading-5 tw-text-iron-100 md:tw-text-sm";
const REPORT_ROW_META_CLASS_NAME =
  "tw-text-xs tw-font-medium tw-leading-5 tw-text-iron-400 md:tw-text-sm";
const ACTIVE_REPORT_ROW_CLASS_NAME = "!tw-bg-iron-900/80 hover:!tw-bg-iron-900";
const STANDARD_REPORT_ROW_CLASS_NAME =
  "!tw-bg-iron-900/50 hover:!tw-bg-iron-900/70 focus-within:!tw-bg-iron-900/70";

function formatVisibleSubscriptionCount(
  locale: SupportedLocale,
  count: number
): string {
  return `x${formatInteger(locale, Math.max(0, count || 0))}`;
}

function formatAccessibleSubscriptionCount(
  locale: SupportedLocale,
  count: number
): string {
  return formatInteger(locale, Math.max(0, count || 0));
}

function getMemeCardName(locale: SupportedLocale, name: string): string {
  return name || t(locale, "collectionControls.report.card");
}

function getMemeCardAriaLabel(
  locale: SupportedLocale,
  count: RedeemedSubscriptionCounts
): string {
  const tokenId = getMemeTokenIdLabel(count.token_id);
  return t(locale, "collectionControls.report.named", {
    tokenId,
    name: getMemeCardName(locale, count.name),
  });
}

const ReportRowLink = forwardRef<
  HTMLAnchorElement,
  Readonly<{
    href: string;
    gridClassName: string;
    className?: string;
    ariaLabel: string;
    children: ReactNode;
  }>
>(function ReportRowLink(
  { href, gridClassName, className, ariaLabel, children },
  ref
) {
  return (
    <Link
      ref={ref}
      href={href}
      className={`${REPORT_ROW_LINK_CLASS_NAME} ${gridClassName} ${className ?? ""}`}
      aria-label={ariaLabel}
    >
      {children}
    </Link>
  );
});

function MemeCardSummary(
  props: Readonly<{
    count: RedeemedSubscriptionCounts;
    className?: string;
  }>
) {
  const locale = useBrowserLocale();
  const dateTime = Time.fromString(props.count.mint_date);
  const tokenId = getMemeTokenIdLabel(props.count.token_id);
  const memeName = getMemeCardName(locale, props.count.name);

  return (
    <div
      className={`tw-flex tw-min-w-0 tw-items-center tw-gap-3 ${props.className ?? ""}`}
    >
      <div className="tw-relative tw-flex tw-size-10 tw-shrink-0 tw-items-center tw-justify-center">
        <Image
          fill
          unoptimized
          src={props.count.image_url}
          alt={memeName}
          sizes="50px"
          className="tw-rounded-sm tw-object-contain"
        />
      </div>
      <div className="tw-flex tw-min-w-0 tw-flex-col">
        <span className={REPORT_ROW_TITLE_CLASS_NAME}>
          #{tokenId} - {memeName}
        </span>
        <span className={REPORT_ROW_META_CLASS_NAME}>
          {t(locale, "memeCalendar.grid.zoom.szn", { value: props.count.szn })}
          {" / "}
          {formatFullDate(dateTime.toDate(), "local", locale)}
        </span>
      </div>
    </div>
  );
}

function ReportCountStat(
  props: Readonly<{
    label: string;
    value: string;
    accessibleValue?: string;
    active?: boolean;
    showMobileLabel?: boolean;
  }>
) {
  const showMobileLabel = props.showMobileLabel ?? props.active ?? false;

  return (
    <span
      className={[
        "tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5",
        props.active
          ? "tw-items-start tw-rounded-lg tw-bg-black/15 tw-p-3 tw-ring-1 tw-ring-white/5 sm:tw-items-center sm:tw-rounded-none sm:tw-bg-transparent sm:tw-p-0 sm:tw-ring-0"
          : "tw-shrink-0 tw-items-end sm:tw-items-center",
      ].join(" ")}
    >
      <span className="tw-sr-only">
        {props.label}: {props.accessibleValue ?? props.value}
      </span>
      {showMobileLabel ? (
        <span
          className="tw-text-xs tw-font-medium tw-leading-4 tw-text-iron-400 sm:tw-hidden"
          aria-hidden="true"
        >
          {props.label}
        </span>
      ) : null}
      <span
        className="tw-text-xs tw-font-medium tw-leading-5 tw-text-iron-100 md:tw-text-sm"
        aria-hidden="true"
      >
        {props.value}
      </span>
    </span>
  );
}

export function ActiveSubscriptionRow(
  props: Readonly<{
    count: RedeemedSubscriptionCounts;
    subscribedCount: SubscriptionCounts | null;
  }>
) {
  const locale = useBrowserLocale();

  const tokenId = getMemeTokenIdLabel(props.count.token_id);
  const subscribed =
    props.subscribedCount &&
    areMemeTokenIdsEqual(props.subscribedCount.token_id, props.count.token_id)
      ? {
          accessibleValue: formatAccessibleSubscriptionCount(
            locale,
            props.subscribedCount.count
          ),
          value: formatVisibleSubscriptionCount(
            locale,
            props.subscribedCount.count
          ),
        }
      : t(locale, "common.unavailable");

  return (
    <ReportRowLink
      href={`/the-memes/${tokenId}`}
      gridClassName={`tw-grid-cols-2 ${ACTIVE_REPORT_GRID_CLASS_NAME}`}
      className={ACTIVE_REPORT_ROW_CLASS_NAME}
      ariaLabel={getMemeCardAriaLabel(locale, props.count)}
    >
      <MemeCardSummary
        count={props.count}
        className="tw-col-span-2 sm:tw-col-span-1"
      />
      <ReportCountStat
        label={t(locale, "emma.subscribed")}
        value={typeof subscribed === "string" ? subscribed : subscribed.value}
        accessibleValue={
          typeof subscribed === "string"
            ? subscribed
            : subscribed.accessibleValue
        }
        active
      />
      <ReportCountStat
        label={t(locale, "emma.airdropped")}
        value={formatVisibleSubscriptionCount(locale, props.count.count)}
        accessibleValue={formatAccessibleSubscriptionCount(
          locale,
          props.count.count
        )}
        active
      />
    </ReportRowLink>
  );
}

export const SubscriptionDayRow = forwardRef<
  HTMLAnchorElement,
  Readonly<{
    className: string;
    count: SubscriptionCounts;
    date: SeasonMintRow;
  }>
>(function SubscriptionDayRow({ className, count, date }, ref) {
  const locale = useBrowserLocale();

  const tokenId = getMemeTokenIdLabel(count.token_id);

  return (
    <ReportRowLink
      ref={ref}
      href={`/the-memes/${tokenId}`}
      gridClassName={`tw-grid-cols-[minmax(0,1fr)_auto] ${STANDARD_REPORT_GRID_CLASS_NAME}`}
      className={`${STANDARD_REPORT_ROW_CLASS_NAME} ${className}`}
      ariaLabel={t(locale, "collectionControls.report.view", { tokenId })}
    >
      <div className="tw-flex tw-min-w-0 tw-flex-col">
        <span className={REPORT_ROW_TITLE_CLASS_NAME}>
          The Memes #{tokenId}
        </span>
        <span className={REPORT_ROW_META_CLASS_NAME}>
          {t(locale, "memeCalendar.grid.zoom.szn", {
            value: displayedSeasonNumberFromIndex(date.seasonIndex),
          })}
          {" / "}
          {formatFullDate(date.utcDay, "utc", locale)}
        </span>
      </div>
      <ReportCountStat
        label={t(locale, "emma.subscriptions")}
        value={formatVisibleSubscriptionCount(locale, count.count)}
        accessibleValue={formatAccessibleSubscriptionCount(locale, count.count)}
      />
    </ReportRowLink>
  );
});

export function RedeemedSubscriptionRow(
  props: Readonly<{
    count: RedeemedSubscriptionCounts;
  }>
) {
  const locale = useBrowserLocale();

  const tokenId = getMemeTokenIdLabel(props.count.token_id);

  return (
    <ReportRowLink
      href={`/the-memes/${tokenId}`}
      gridClassName={`tw-grid-cols-[minmax(0,1fr)_auto] ${STANDARD_REPORT_GRID_CLASS_NAME}`}
      className={STANDARD_REPORT_ROW_CLASS_NAME}
      ariaLabel={getMemeCardAriaLabel(locale, props.count)}
    >
      <MemeCardSummary count={props.count} />
      <ReportCountStat
        label={t(locale, "emma.subscriptions")}
        value={formatVisibleSubscriptionCount(locale, props.count.count)}
        accessibleValue={formatAccessibleSubscriptionCount(
          locale,
          props.count.count
        )}
      />
    </ReportRowLink>
  );
}
