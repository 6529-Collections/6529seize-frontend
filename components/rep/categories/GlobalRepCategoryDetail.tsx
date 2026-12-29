"use client";

import "@/i18n/namespaces/rating-display";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getUnderlineTabClasses } from "@/components/common/underlineTabStyles";

import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import { NETWORK_PAGE_TITLE_CLASSES } from "@/components/network/networkPageLayoutClasses";
import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import type { ApiGlobalRepCategoryGiver } from "@/generated/models/ApiGlobalRepCategoryGiver";
import type { ApiGlobalRepCategoryRating } from "@/generated/models/ApiGlobalRepCategoryRating";
import type { ApiGlobalRepCategoryRecipient } from "@/generated/models/ApiGlobalRepCategoryRecipient";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { formatInteger } from "@/i18n/format";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import "@/i18n/namespaces/profile-rep";
import { t, type MessageKey } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
} from "@heroicons/react/24/outline";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import {
  fetchGlobalRepCategoryOverview,
  fetchGlobalRepCategoryPage,
  getGlobalRepCategoryOverviewQueryKey,
  getGlobalRepCategoryPageQueryKey,
} from "./globalRepCategory.api";
import GlobalRepCategoryWaveScope from "./GlobalRepCategoryWaveScope";
import {
  GLOBAL_REP_CATEGORY_PAGE_SIZE,
  formatRepCategoryDate,
  getProfileAvatarFallback,
  getProfileDisplay,
  getProfileHref,
  getProfileTooltipUser,
  getRepCategoryPath,
  type GlobalRepCategorySort,
  type GlobalRepCategoryTab,
} from "./globalRepCategory.helpers";
import { LoadMoreSentinel, MetricTile, StateBlock } from "./RepCategoryUi";

const TAB_LABELS = {
  overview: "ratingDisplay.category.overviewTab",
  recipients: "ratingDisplay.category.recipientsLabel",
  givers: "ratingDisplay.category.giversLabel",
  pairings: "ratingDisplay.category.pairingsLabel",
  recent: "rep.categories.wave.sort.recent",
} as const satisfies Record<GlobalRepCategoryTab, MessageKey>;

const TABS = Object.keys(TAB_LABELS) as GlobalRepCategoryTab[];

type RepCategoryScope = "profile" | "wave";

function getScopes(
  locale: SupportedLocale
): CommonSelectItem<RepCategoryScope>[] {
  return [
    {
      key: "profile",
      label: t(locale, "ratingDisplay.category.profileScope"),
      value: "profile",
    },
    {
      key: "wave",
      label: t(locale, "rep.categories.wave.metrics.rep"),
      value: "wave",
    },
  ];
}

function getSorts(
  locale: SupportedLocale
): CommonSelectItem<GlobalRepCategorySort>[] {
  return [
    {
      key: "rep_desc",
      label: t(locale, "rep.categories.wave.sort.repDesc"),
      value: "rep_desc",
    },
    {
      key: "rep_asc",
      label: t(locale, "rep.categories.wave.sort.repAsc"),
      value: "rep_asc",
    },
    {
      key: "recent",
      label: t(locale, "rep.categories.wave.sort.recent"),
      value: "recent",
    },
  ];
}

const PRESENTATION_CLASSNAME = `
  [&_.rep-category-eyebrow]:!tw-mb-1 [&_.rep-category-eyebrow]:!tw-mt-0 [&_.rep-category-eyebrow]:!tw-text-xs [&_.rep-category-eyebrow]:!tw-font-semibold [&_.rep-category-eyebrow]:!tw-uppercase [&_.rep-category-eyebrow]:!tw-tracking-wider [&_.rep-category-eyebrow]:!tw-text-iron-500
  [&_.rep-category-header-actions]:tw-items-center [&_.rep-category-layout]:!tw-gap-5 sm:[&_.rep-category-layout]:!tw-gap-6
  [&_.rep-category-load-more]:!tw-rounded-lg [&_.rep-category-load-more]:!tw-border-iron-800 [&_.rep-category-load-more]:!tw-bg-iron-950 [&_.rep-category-load-more]:!tw-px-5 hover:[&_.rep-category-load-more]:!tw-bg-iron-900
  [&_.rep-category-metric-label]:!tw-mb-1 [&_.rep-category-metric-label]:!tw-mt-0 [&_.rep-category-metric-label]:!tw-whitespace-nowrap [&_.rep-category-metric-label]:!tw-text-[0.625rem] [&_.rep-category-metric-label]:!tw-font-semibold [&_.rep-category-metric-label]:!tw-uppercase [&_.rep-category-metric-label]:!tw-tracking-normal [&_.rep-category-metric-label]:!tw-text-iron-500 sm:[&_.rep-category-metric-label]:!tw-text-xs sm:[&_.rep-category-metric-label]:!tw-tracking-wider
  [&_.rep-category-metric-value]:!tw-mt-0 [&_.rep-category-metric-value]:!tw-whitespace-nowrap [&_.rep-category-metric-value]:!tw-text-sm [&_.rep-category-metric-value]:!tw-font-normal [&_.rep-category-metric-value]:!tw-leading-tight [&_.rep-category-metric-value]:!tw-tracking-tight [&_.rep-category-metric-value]:!tw-text-iron-200 sm:[&_.rep-category-metric-value]:!tw-text-lg lg:[&_.rep-category-metric-value]:!tw-text-2xl
  [&_.rep-category-metric:first-child_.rep-category-metric-value]:!tw-font-semibold [&_.rep-category-metric:first-child_.rep-category-metric-value]:!tw-text-primary-300
  [&_.rep-category-metric]:!tw-min-w-0 [&_.rep-category-metric]:!tw-rounded-lg [&_.rep-category-metric]:!tw-border-0 [&_.rep-category-metric]:!tw-bg-transparent [&_.rep-category-metric]:!tw-px-0 [&_.rep-category-metric]:!tw-py-0 sm:[&_.rep-category-metric]:!tw-px-1 lg:[&_.rep-category-metric]:!tw-px-2
  [&_.rep-category-metrics]:!tw-grid-cols-2 [&_.rep-category-metrics]:!tw-gap-x-2 [&_.rep-category-metrics]:!tw-gap-y-4 min-[380px]:[&_.rep-category-metrics]:!tw-grid-cols-4 min-[380px]:[&_.rep-category-metrics]:!tw-gap-x-1 sm:[&_.rep-category-metrics]:!tw-gap-x-4 lg:[&_.rep-category-metrics]:!tw-gap-x-6 [&_.rep-category-overview]:!tw-gap-6
  [&_.rep-category-wave-metrics]:!tw-grid-cols-2 sm:[&_.rep-category-wave-metrics]:!tw-grid-cols-3
  [&_.rep-category-preview-grid]:!tw-grid-cols-1 [&_.rep-category-preview-grid]:!tw-gap-x-4 [&_.rep-category-preview-grid]:!tw-gap-y-8 sm:[&_.rep-category-preview-grid]:!tw-grid-cols-2 sm:[&_.rep-category-preview-grid]:!tw-gap-x-8 [&_.rep-category-preview-grid]:tw-border-b-0 [&_.rep-category-preview-grid]:tw-border-l-0 [&_.rep-category-preview-grid]:tw-border-r-0 [&_.rep-category-preview-grid]:tw-border-t [&_.rep-category-preview-grid]:tw-border-solid [&_.rep-category-preview-grid]:tw-border-iron-900 [&_.rep-category-preview-grid]:tw-pt-6
  [&_.rep-category-preview-list]:!tw-gap-1.5 [&_.rep-category-preview-row]:!tw-gap-2 [&_.rep-category-preview-row]:!tw-rounded-lg [&_.rep-category-preview-row]:!tw-border [&_.rep-category-preview-row]:!tw-border-solid [&_.rep-category-preview-row]:!tw-border-white/[0.08] [&_.rep-category-preview-row]:!tw-bg-white/[0.04] [&_.rep-category-preview-row]:tw-transition-colors hover:[&_.rep-category-preview-row]:!tw-border-white/[0.12] hover:[&_.rep-category-preview-row]:!tw-bg-white/[0.06]
  [&_.rep-category-activity-row]:!tw-py-3
  [&_.rep-category-preview-section]:tw-px-0 sm:[&_.rep-category-preview-section]:tw-px-1 lg:[&_.rep-category-preview-section]:tw-px-2 [&_.rep-category-preview-title]:!tw-mb-3 [&_.rep-category-preview-title]:!tw-mt-0 [&_.rep-category-preview-title]:!tw-text-xs [&_.rep-category-preview-title]:!tw-font-semibold [&_.rep-category-preview-title]:!tw-uppercase [&_.rep-category-preview-title]:!tw-tracking-wider [&_.rep-category-preview-title]:!tw-text-iron-500
  [&_.rep-category-preview-value]:!tw-font-normal [&_.rep-category-preview-value]:!tw-tracking-tight [&_.rep-category-preview-value]:!tw-text-iron-400 [&_.rep-category-profile-avatar]:!tw-h-7 [&_.rep-category-profile-avatar]:!tw-w-7 sm:[&_.rep-category-profile-avatar]:!tw-h-8 sm:[&_.rep-category-profile-avatar]:!tw-w-8
  md:[&_.rep-category-activity-grid]:!tw-gap-4
  [&_.rep-category-scope]:tw-w-fit [&_.rep-category-scope]:tw-max-w-full
  [&_.rep-category-sort-row]:!tw-justify-start [&_.rep-category-sort]:tw-w-full sm:[&_.rep-category-sort]:tw-w-fit
  [&_.rep-category-state]:!tw-rounded-xl [&_.rep-category-state]:!tw-border-iron-800/50 [&_.rep-category-state]:!tw-bg-iron-900/20
  [&_.rep-category-table-frame]:!tw-rounded-xl [&_.rep-category-table-frame]:!tw-border-0 [&_.rep-category-table-frame]:!tw-bg-iron-950 [&_.rep-category-table-frame]:tw-ring-1 [&_.rep-category-table-frame]:tw-ring-inset [&_.rep-category-table-frame]:tw-ring-iron-900
  [&_.rep-category-table-head]:!tw-bg-iron-900 [&_.rep-category-table-head]:!tw-text-[0.6875rem] [&_.rep-category-table-head]:!tw-font-medium [&_.rep-category-table-head]:!tw-tracking-wide [&_.rep-category-table-row]:tw-transition-colors hover:[&_.rep-category-table-row]:tw-bg-iron-900 [&_.rep-category-table]:!tw-bg-transparent
  [&_.rep-category-wave-content]:!tw-gap-6 [&_.rep-category-wave-controls]:!tw-border-0 [&_.rep-category-wave-link]:!tw-text-iron-200
`;

function ProfileCell({
  profile,
  compact = false,
}: {
  readonly profile: ApiProfileMin;
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  const display = getProfileDisplay(profile, locale);

  return (
    <UserProfileTooltipWrapper user={getProfileTooltipUser(profile)}>
      <Link
        href={getProfileHref(profile)}
        prefetch={false}
        className={`rep-category-profile tw-group/rep-category-profile tw-flex tw-min-w-0 tw-items-center tw-text-left tw-no-underline focus-visible:tw-rounded-lg focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${
          compact ? "tw-gap-2" : "tw-gap-3"
        }`}
      >
        <span className="rep-category-profile-avatar tw-flex tw-h-8 tw-w-8 tw-flex-shrink-0 tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-full tw-bg-iron-900 tw-ring-1 tw-ring-white/10">
          {profile.pfp ? (
            <Image
              unoptimized
              src={getScaledImageUri(profile.pfp, ImageScale.W_AUTO_H_50)}
              alt={t(locale, "ratingDisplay.category.profileImage", {
                name: display,
              })}
              width={32}
              height={32}
              className="tw-h-full tw-w-full tw-object-cover"
            />
          ) : (
            <span className="tw-text-[0.6875rem] tw-font-semibold tw-text-iron-300">
              {getProfileAvatarFallback(profile, locale)}
            </span>
          )}
        </span>
        <span className="rep-category-profile-name tw-min-w-0 tw-truncate tw-text-sm tw-font-semibold tw-text-iron-100 tw-transition-colors group-hover/rep-category-profile:tw-text-iron-400 group-focus-visible/rep-category-profile:tw-text-iron-400">
          {display}
        </span>
      </Link>
    </UserProfileTooltipWrapper>
  );
}

function MiniList({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="rep-category-preview-section tw-min-w-0">
      <h3 className="rep-category-preview-title tw-mb-3 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500">
        {title}
      </h3>
      <div className="rep-category-preview-list tw-flex tw-flex-col tw-gap-2">
        {children}
      </div>
    </section>
  );
}

function RepTotalMiniRow({
  profile,
  totalRep,
}: {
  readonly profile: ApiProfileMin;
  readonly totalRep: number;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="rep-category-preview-row tw-flex tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/5 tw-bg-white/[0.02] tw-px-3 tw-py-2.5">
      <ProfileCell profile={profile} />
      <span className="rep-category-preview-value tw-flex-shrink-0 tw-text-sm tw-font-semibold tw-text-iron-200">
        {formatInteger(locale, totalRep)}
      </span>
    </div>
  );
}

function RatingMiniRow({
  item,
}: {
  readonly item: ApiGlobalRepCategoryRating;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="rep-category-preview-row rep-category-activity-row tw-rounded-lg tw-border tw-border-solid tw-border-white/5 tw-bg-white/[0.02] tw-px-3 tw-py-2.5">
      <div className="rep-category-activity-grid tw-grid tw-grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem] tw-items-center tw-gap-2 md:tw-gap-4">
        <div className="rep-category-activity-giver tw-flex tw-min-w-0 tw-items-center tw-justify-between tw-gap-2">
          <ProfileCell profile={item.giver} compact />
          <span className="tw-sr-only">
            {t(locale, "rep.categories.activity.direction")}
          </span>
          <ArrowRightIcon
            aria-hidden="true"
            className="tw-h-3.5 tw-w-3.5 tw-flex-shrink-0 tw-text-iron-500"
          />
        </div>
        <div className="rep-category-activity-recipient tw-min-w-0">
          <ProfileCell profile={item.recipient} compact />
        </div>
        <span className="rep-category-preview-value tw-whitespace-nowrap tw-text-right tw-text-sm tw-font-semibold tw-text-iron-200">
          {t(locale, "rep.categories.activity.value", {
            value: formatInteger(locale, item.rep),
          })}
        </span>
      </div>
    </div>
  );
}

function OverviewContent({ category }: { readonly category: string }) {
  const locale = useBrowserLocale();
  const overviewQuery = useQuery({
    queryKey: getGlobalRepCategoryOverviewQueryKey(category),
    queryFn: async () => await fetchGlobalRepCategoryOverview(category),
  });

  if (overviewQuery.isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={t(locale, "rep.categories.loadingOverview")}
        className="tw-flex tw-justify-center tw-py-12"
      >
        <CircleLoader size={CircleLoaderSize.XXLARGE} />
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <StateBlock
        title={t(locale, "ratingDisplay.category.overviewLoadError")}
        message={
          overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : t(locale, "ratingDisplay.category.overviewErrorMessage")
        }
        onRetry={() => {
          overviewQuery.refetch().catch(() => undefined);
        }}
      />
    );
  }

  const overview = overviewQuery.data;

  return (
    <div className="rep-category-overview tw-flex tw-flex-col tw-gap-6">
      <div className="rep-category-metrics tw-grid tw-w-full tw-max-w-3xl tw-grid-cols-2 tw-gap-3 lg:tw-grid-cols-4">
        <MetricTile
          label={t(locale, "ratingDisplay.category.totalRepLabel")}
          value={overview.total_rep}
        />
        <MetricTile
          label={t(locale, "ratingDisplay.category.giversLabel")}
          value={overview.giver_count}
        />
        <MetricTile
          label={t(locale, "ratingDisplay.category.recipientsLabel")}
          value={overview.recipient_count}
        />
        <MetricTile
          label={t(locale, "ratingDisplay.category.pairingsLabel")}
          value={overview.pair_count}
        />
      </div>

      <div className="rep-category-preview-grid tw-grid tw-grid-cols-1 tw-gap-5 lg:tw-grid-cols-2">
        <MiniList
          title={t(locale, "ratingDisplay.category.recipientsPreviewLabel")}
        >
          {overview.top_recipients.length > 0 ? (
            overview.top_recipients.map((item) => (
              <RepTotalMiniRow
                key={item.profile.id}
                profile={item.profile}
                totalRep={item.total_rep}
              />
            ))
          ) : (
            <p className="tw-mb-0 tw-text-sm tw-text-iron-500">
              {t(locale, "ratingDisplay.category.noRecipientsFound")}
            </p>
          )}
        </MiniList>

        <MiniList
          title={t(locale, "ratingDisplay.category.giversPreviewLabel")}
        >
          {overview.top_givers.length > 0 ? (
            overview.top_givers.map((item) => (
              <RepTotalMiniRow
                key={item.profile.id}
                profile={item.profile}
                totalRep={item.total_rep}
              />
            ))
          ) : (
            <p className="tw-mb-0 tw-text-sm tw-text-iron-500">
              {t(locale, "ratingDisplay.category.noGiversFound")}
            </p>
          )}
        </MiniList>
      </div>

      <div className="tw-pt-2 sm:tw-pt-6">
        <MiniList
          title={t(locale, "ratingDisplay.category.recentActivityLabel")}
        >
          {overview.recently_updated.length > 0 ? (
            overview.recently_updated.map((item) => (
              <RatingMiniRow
                key={`${item.giver.id}-${item.recipient.id}-${item.last_modified}`}
                item={item}
              />
            ))
          ) : (
            <p className="tw-mb-0 tw-text-sm tw-text-iron-500">
              {t(locale, "ratingDisplay.category.noRecentActivityFound")}
            </p>
          )}
        </MiniList>
      </div>
    </div>
  );
}

function TableHeader({ tab }: { readonly tab: GlobalRepCategoryTab }) {
  const locale = useBrowserLocale();
  if (tab === "recipients") {
    return (
      <tr>
        <th scope="col" className="tw-w-16 tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "rep.categories.wave.table.rank")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-left">
          {t(locale, "ratingDisplay.category.repRecipientLabel")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "rep.categories.wave.table.rep")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "ratingDisplay.category.repRatersLabel")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "rep.categories.wave.table.lastModified")}
        </th>
      </tr>
    );
  }

  if (tab === "givers") {
    return (
      <tr>
        <th scope="col" className="tw-w-16 tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "rep.categories.wave.table.rank")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-left">
          {t(locale, "ratingDisplay.category.repGiverLabel")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "rep.categories.wave.table.rep")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "ratingDisplay.category.recipientsLabel")}
        </th>
        <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
          {t(locale, "rep.categories.wave.table.lastModified")}
        </th>
      </tr>
    );
  }

  return (
    <tr>
      <th scope="col" className="tw-w-16 tw-px-4 tw-py-3 tw-text-right">
        {t(locale, "rep.categories.wave.table.rank")}
      </th>
      <th scope="col" className="tw-px-4 tw-py-3 tw-text-left">
        {t(locale, "ratingDisplay.category.repGiverLabel")}
      </th>
      <th scope="col" className="tw-px-4 tw-py-3 tw-text-left">
        {t(locale, "ratingDisplay.category.repRecipientLabel")}
      </th>
      <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
        {t(locale, "rep.categories.wave.table.rep")}
      </th>
      <th scope="col" className="tw-px-4 tw-py-3 tw-text-right">
        {t(locale, "rep.categories.wave.table.lastModified")}
      </th>
    </tr>
  );
}

function TableRow({
  item,
  rank,
}: {
  readonly item:
    | ApiGlobalRepCategoryRecipient
    | ApiGlobalRepCategoryGiver
    | ApiGlobalRepCategoryRating;
  readonly rank: number;
}) {
  const locale = useBrowserLocale();
  if ("recipient" in item) {
    return (
      <tr className="rep-category-table-row tw-border-b tw-border-l-0 tw-border-r-0 tw-border-t-0 tw-border-solid tw-border-white/5 last:tw-border-b-0">
        <td className="tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-text-iron-500">
          {formatInteger(locale, rank)}
        </td>
        <td className="tw-px-4 tw-py-3">
          <ProfileCell profile={item.giver} />
        </td>
        <td className="tw-px-4 tw-py-3">
          <ProfileCell profile={item.recipient} />
        </td>
        <td className="tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-font-semibold tw-text-iron-100">
          {formatInteger(locale, item.rep)}
        </td>
        <td className="tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-text-iron-400">
          {formatRepCategoryDate(item.last_modified, locale)}
        </td>
      </tr>
    );
  }

  return (
    <tr className="rep-category-table-row tw-border-b tw-border-l-0 tw-border-r-0 tw-border-t-0 tw-border-solid tw-border-white/5 last:tw-border-b-0">
      <td className="tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-text-iron-500">
        {formatInteger(locale, rank)}
      </td>
      <td className="tw-px-4 tw-py-3">
        <ProfileCell profile={item.profile} />
      </td>
      <td className="tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-font-semibold tw-text-iron-100">
        {formatInteger(locale, item.total_rep)}
      </td>
      <td className="tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-text-iron-300">
        {"rater_count" in item
          ? formatInteger(locale, item.rater_count)
          : formatInteger(locale, item.recipient_count)}
      </td>
      <td className="tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-right tw-text-sm tw-text-iron-400">
        {formatRepCategoryDate(item.last_modified, locale)}
      </td>
    </tr>
  );
}

function PaginatedTable({
  category,
  tab,
  sort,
  onSortChange,
}: {
  readonly category: string;
  readonly tab: Exclude<GlobalRepCategoryTab, "overview">;
  readonly sort: GlobalRepCategorySort;
  readonly onSortChange: (sort: GlobalRepCategorySort) => void;
}) {
  const locale = useBrowserLocale();
  const tabLabel =
    locale === "en-US" || locale === "en-GB" ? tab : t(locale, TAB_LABELS[tab]);
  const effectiveSort = tab === "recent" ? "recent" : sort;
  const pageQuery = useInfiniteQuery({
    queryKey: getGlobalRepCategoryPageQueryKey({
      category,
      tab,
      sort: effectiveSort,
    }),
    queryFn: async ({ pageParam }: { pageParam: number }) =>
      await fetchGlobalRepCategoryPage({
        category,
        tab,
        sort: effectiveSort,
        page: pageParam,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.next ? lastPage.page + 1 : undefined,
  });

  const rows = useMemo(
    () =>
      pageQuery.data?.pages.flatMap((page) =>
        page.data.map((item, index) => ({
          item,
          rank: (page.page - 1) * GLOBAL_REP_CATEGORY_PAGE_SIZE + index + 1,
        }))
      ) ?? [],
    [pageQuery.data?.pages]
  );
  const loadNextPage = () => {
    if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
      pageQuery.fetchNextPage().catch(() => undefined);
    }
  };
  if (pageQuery.isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={t(locale, "ratingDisplay.category.loadingTab", {
          tab: tabLabel,
        })}
        className="tw-flex tw-justify-center tw-py-12"
      >
        <CircleLoader size={CircleLoaderSize.XXLARGE} />
      </div>
    );
  }

  if (pageQuery.isError) {
    return (
      <StateBlock
        title={t(locale, "ratingDisplay.category.repCategoryLoadError")}
        message={
          pageQuery.error instanceof Error
            ? pageQuery.error.message
            : t(locale, "ratingDisplay.category.dataErrorMessage")
        }
        onRetry={() => {
          pageQuery.refetch().catch(() => undefined);
        }}
      />
    );
  }

  return (
    <div className="rep-category-table-content tw-flex tw-flex-col tw-gap-4">
      <div className="rep-category-sort-row tw-flex tw-flex-wrap tw-justify-end tw-gap-3">
        <div className="rep-category-sort tw-min-w-0 tw-max-w-full">
          <CommonTabs<GlobalRepCategorySort>
            variant="connected"
            connectedSize="sm"
            items={getSorts(locale)}
            activeItem={effectiveSort}
            filterLabel={t(locale, "ratingDisplay.sortRepCategoryRows")}
            setSelected={onSortChange}
            isItemDisabled={(option) =>
              tab === "recent" && option.value !== "recent"
            }
            size="sm"
            fill
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <StateBlock
          title={t(locale, "ratingDisplay.category.repNoRowsFound")}
          message={t(locale, "ratingDisplay.category.noRowsMessage")}
        />
      ) : (
        <div className="rep-category-table-frame tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08]">
          <table className="rep-category-table tw-w-full tw-min-w-[44rem] tw-border-collapse tw-bg-white/[0.02] tw-text-left">
            <caption className="tw-sr-only">
              {t(locale, "ratingDisplay.category.tableCaption", {
                tab: tabLabel,
                category,
              })}
            </caption>
            <thead className="rep-category-table-head tw-bg-white/[0.04] tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500">
              <TableHeader tab={tab} />
            </thead>
            <tbody>
              {rows.map((row) => {
                const rowIdentity =
                  "profile" in row.item
                    ? row.item.profile.id
                    : [row.item.giver.id, row.item.recipient.id].join("-");

                return (
                  <TableRow
                    key={`${row.rank}-${rowIdentity}`}
                    item={row.item}
                    rank={row.rank}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pageQuery.hasNextPage && (
        <>
          <LoadMoreSentinel
            canLoadMore={pageQuery.hasNextPage}
            isLoading={pageQuery.isFetchingNextPage}
            onLoadMore={loadNextPage}
          />
          <Button
            variant="tertiary"
            loading={pageQuery.isFetchingNextPage}
            onClick={loadNextPage}
            className="rep-category-load-more tw-self-center"
          >
            {pageQuery.isFetchingNextPage
              ? t(locale, "rep.categories.wave.loadingMore")
              : t(locale, "common.loadMore")}
          </Button>
        </>
      )}
    </div>
  );
}

export default function GlobalRepCategoryDetail({
  category,
  mode = "page",
  showFullPageLink = false,
  showSearchLink = false,
  className = "",
}: {
  readonly category: string;
  readonly mode?: "page" | "dialog";
  readonly showFullPageLink?: boolean;
  readonly showSearchLink?: boolean;
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  const [activeTab, setActiveTab] = useState<GlobalRepCategoryTab>("overview");
  const [sort, setSort] = useState<GlobalRepCategorySort>("rep_desc");
  const [activeScope, setActiveScope] = useState<RepCategoryScope>("profile");

  return (
    <div
      className={`rep-category-dialog-content tailwind-scope tw-text-iron-100 ${PRESENTATION_CLASSNAME} ${className}`}
    >
      <div className="rep-category-layout tw-flex tw-flex-col tw-gap-5">
        <div className="rep-category-header tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-items-start sm:tw-justify-between">
          <div className="tw-min-w-0">
            <p className="rep-category-eyebrow tw-mb-2 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-primary-300">
              {t(locale, "ratingDisplay.category.repCategoryLabel")}
            </p>
            <h1
              className={`rep-category-title tw-break-words ${
                mode === "page"
                  ? NETWORK_PAGE_TITLE_CLASSES
                  : "tw-m-0 tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-2xl"
              }`}
            >
              {category}
            </h1>
          </div>
          {showSearchLink && (
            <div className="rep-category-header-actions tw-flex tw-flex-wrap tw-gap-2">
              <ButtonLink href="/rep/categories" variant="tertiary" size="sm">
                <ArrowLeftIcon
                  aria-hidden="true"
                  className="tw-size-3.5 tw-flex-shrink-0"
                />
                {t(locale, "ratingDisplay.category.repBackToCategorySearch")}
              </ButtonLink>
            </div>
          )}
        </div>

        <div className="rep-category-scope-row tw-flex tw-items-center tw-justify-between tw-gap-3">
          <div className="rep-category-scope tw-min-w-0 tw-max-w-full">
            <CommonTabs<RepCategoryScope>
              variant="connected"
              connectedSize="sm"
              items={getScopes(locale)}
              activeItem={activeScope}
              filterLabel={t(locale, "ratingDisplay.repCategoryScope")}
              setSelected={setActiveScope}
              size="sm"
              fill={false}
            />
          </div>
          {showFullPageLink && (
            <ButtonLink
              href={getRepCategoryPath(category)}
              variant="tertiary"
              size="sm"
            >
              {t(locale, "ratingDisplay.category.repOpenFullPage")}
              <ArrowUpRightIcon
                aria-hidden="true"
                className="tw-size-3.5 tw-flex-shrink-0"
              />
            </ButtonLink>
          )}
        </div>

        {activeScope === "profile" ? (
          <>
            <div
              role="tablist"
              aria-label={t(locale, "rep.categories.globalSections")}
              className="rep-category-section-tabs tw-flex tw-gap-x-1 tw-overflow-x-auto tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800"
            >
              {TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  aria-controls={`global-rep-category-${tab}`}
                  id={`global-rep-category-tab-${tab}`}
                  onClick={() => setActiveTab(tab)}
                  className={`${getUnderlineTabClasses({ active: activeTab === tab, size: "sm" })} rep-category-section-tab tw-px-3 tw-py-3`}
                >
                  {t(locale, TAB_LABELS[tab])}
                </button>
              ))}
            </div>

            <div
              role="tabpanel"
              id={`global-rep-category-${activeTab}`}
              aria-labelledby={`global-rep-category-tab-${activeTab}`}
              className="rep-category-panel"
            >
              {activeTab === "overview" ? (
                <OverviewContent category={category} />
              ) : (
                <PaginatedTable
                  category={category}
                  tab={activeTab}
                  sort={sort}
                  onSortChange={setSort}
                />
              )}
            </div>
          </>
        ) : (
          <GlobalRepCategoryWaveScope category={category} />
        )}
      </div>
    </div>
  );
}
