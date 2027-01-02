"use client";

import "@/i18n/namespaces/network-browse";
import type { CommunityMembersQuery } from "@/app/network/page";
import { useAuth } from "@/components/auth/Auth";
import { NETWORK_PAGE_TITLE_CLASSES } from "@/components/network/networkPageLayoutClasses";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import CommonTablePagination from "@/components/utils/table/paginator/CommonTablePagination";
import { useActiveGroup } from "@/contexts/ActiveGroupContext";
import { useSetTitle } from "@/contexts/TitleContext";
import { ApiCommunityMembersSortOption } from "@/generated/models/ApiCommunityMembersSortOption";
import { SortDirection } from "@/entities/ISort";
import type { ApiCommunityMemberOverview } from "@/generated/models/ApiCommunityMemberOverview";
import type { Page } from "@/helpers/Types";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDebounce } from "react-use";
import CommunityMembersMobileSortContent from "./members-table/CommunityMembersMobileSortContent";
import CommunityMembersTable from "./members-table/CommunityMembersTable";
import CommunityMembersTableSkeleton from "./members-table/CommunityMembersTableSkeleton";

import {
  BarsArrowDownIcon,
  ChevronRightIcon,
  FunnelIcon,
} from "@heroicons/react/24/outline";
import MobileWrapperDialog from "../mobile-wrapper-dialog/MobileWrapperDialog";
import CommunityMembersGroupDetails from "./CommunityMembersGroupDetails";
import CommunityMembersGroupFilter from "./CommunityMembersGroupFilter";
import type { GroupCriteriaView } from "@/components/groups/assignment/GroupCriteriaEditor";

interface QueryUpdateInput {
  name: keyof typeof SEARCH_PARAMS_FIELDS;
  value: string | null;
}

const SEARCH_PARAMS_FIELDS = {
  page: "page",
  sortBy: "sort-by",
  sortDirection: "sort-direction",
  group: "group",
} as const;

const NETWORK_DIALOG_HEADER_CLASS_NAME =
  "tw-border-b tw-border-x-0 tw-border-t-0 tw-border-solid tw-border-iron-800 tw-pb-3.5 tw-pt-4";

function NetworkHeaderActionButton({
  active = false,
  children,
  compact = false,
  expanded,
  hasPopup = false,
  label,
  onClick,
}: {
  readonly active?: boolean | undefined;
  readonly children: ReactNode;
  readonly compact?: boolean | undefined;
  readonly expanded?: boolean | undefined;
  readonly hasPopup?: boolean | undefined;
  readonly label: string;
  readonly onClick: () => void;
}) {
  const locale = useBrowserLocale();
  const hasHydrated = useHasHydrated();
  const buttonClassName = [
    "tw-group tw-relative tw-inline-flex tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-lg tw-border-0 tw-text-xs tw-font-semibold tw-transition tw-duration-200 tw-ease-out focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-primary-400/40 focus-visible:tw-ring-primary-400",
    compact
      ? "tw-h-9 tw-w-9 tw-px-0 sm:tw-h-8 sm:tw-w-8"
      : "tw-min-h-9 tw-min-w-9 tw-max-w-full tw-px-2.5 sm:tw-min-h-8 sm:tw-min-w-8 sm:tw-px-2",
    active
      ? "tw-bg-primary-500/15 tw-text-primary-300 tw-ring-1 tw-ring-inset tw-ring-white/10"
      : "tw-bg-transparent tw-text-iron-300 hover:tw-bg-white/5 hover:tw-text-iron-50",
  ].join(" ");

  return (
    <button
      type="button"
      disabled={!hasHydrated}
      className={buttonClassName}
      onClick={onClick}
      aria-label={
        active ? t(locale, "network.actions.active", { label }) : label
      }
      aria-haspopup={hasPopup ? "dialog" : undefined}
      aria-expanded={hasPopup ? expanded : undefined}
    >
      {children}
      {active && (
        <span
          aria-hidden="true"
          className="tw-absolute tw-right-1.5 tw-top-1.5 tw-size-1.5 tw-rounded-full tw-bg-primary-300"
        />
      )}
    </button>
  );
}

export default function CommunityMembers() {
  const locale = useBrowserLocale();
  const title = t(locale, "titleContext.routes.network");
  useSetTitle(title);
  const { activeProfileProxy, connectedProfile, isAuthenticated } = useAuth();
  const isDesktopViewport = useMediaQuery("(min-width: 1024px)");
  const hasTouchPointer = useMediaQuery("(any-pointer: coarse)");
  const centeredFilterModal = isDesktopViewport && !hasTouchPointer;

  const defaultSortBy = ApiCommunityMembersSortOption.Level;
  const defaultSortDirection = SortDirection.DESC;
  const defaultPageSize = 50;
  const defaultPage = 1;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { activeGroupId, setActiveGroupId } = useActiveGroup();
  const viewerIdentityKey = useMemo(() => {
    const connectedIdentityKey =
      connectedProfile?.id ?? connectedProfile?.handle;
    if (!isAuthenticated || !connectedIdentityKey) {
      return null;
    }

    if (activeProfileProxy?.id) {
      return `proxy:${connectedIdentityKey}:${activeProfileProxy.id}`;
    }

    return `profile:${connectedIdentityKey}`;
  }, [
    activeProfileProxy,
    connectedProfile?.handle,
    connectedProfile?.id,
    isAuthenticated,
  ]);

  const convertSortBy = useCallback(
    (sort: string | null): ApiCommunityMembersSortOption => {
      if (!sort) return defaultSortBy;
      const normalized = sort.toLowerCase() as ApiCommunityMembersSortOption;
      // The xTDH column is gone, so an old xTDH sort link falls back to the default.
      if (
        !normalized.includes("xtdh") &&
        !normalized.startsWith("combined_tdh") &&
        Object.values(ApiCommunityMembersSortOption).includes(normalized)
      ) {
        return normalized;
      }
      return defaultSortBy;
    },
    [defaultSortBy]
  );

  const convertSortDirection = useCallback(
    (sortDirection: string | null): SortDirection => {
      if (!sortDirection) return defaultSortDirection;
      if (
        Object.values(SortDirection).includes(
          sortDirection.toUpperCase() as SortDirection
        )
      ) {
        return sortDirection.toUpperCase() as SortDirection;
      }
      return defaultSortDirection;
    },
    [defaultSortDirection]
  );

  const params = useMemo<CommunityMembersQuery>(() => {
    const page = parseInt(searchParams?.get(SEARCH_PARAMS_FIELDS.page) || "");
    const sortBy = searchParams?.get(SEARCH_PARAMS_FIELDS.sortBy);
    const sortDirection = searchParams?.get(SEARCH_PARAMS_FIELDS.sortDirection);
    const group = searchParams?.get(SEARCH_PARAMS_FIELDS.group);
    const query: CommunityMembersQuery = {
      page: page || defaultPage,
      page_size: defaultPageSize,
      sort: sortBy ? convertSortBy(sortBy) : defaultSortBy,
      sort_direction: sortDirection
        ? convertSortDirection(sortDirection)
        : defaultSortDirection,
    };
    if (group) {
      query.group_id = group;
    }
    return query;
  }, [
    convertSortBy,
    convertSortDirection,
    defaultPage,
    defaultPageSize,
    defaultSortBy,
    defaultSortDirection,
    searchParams,
  ]);

  const createQueryString = useCallback(
    (updateItems: QueryUpdateInput[], lowerCase: boolean = true): string => {
      const searchParamsStr = new URLSearchParams(searchParams?.toString());
      for (const { name, value } of updateItems) {
        const key = SEARCH_PARAMS_FIELDS[name];
        if (!value) {
          searchParamsStr.delete(key);
        } else {
          searchParamsStr.set(key, lowerCase ? value.toLowerCase() : value);
        }
      }
      return searchParamsStr.toString();
    },
    [searchParams]
  );

  const calculateSortDirection = ({
    newSortBy,
    currentSortBy,
    currentSortDirection,
  }: {
    newSortBy: ApiCommunityMembersSortOption;
    currentSortBy: ApiCommunityMembersSortOption;
    currentSortDirection: SortDirection;
  }): SortDirection | null => {
    if (newSortBy === currentSortBy) {
      if (currentSortDirection === SortDirection.ASC) {
        return SortDirection.DESC;
      }
      return SortDirection.ASC;
    }
    return defaultSortDirection;
  };

  const [debouncedParams, setDebouncedParams] = useState<CommunityMembersQuery>(
    () => params
  );

  useDebounce(() => setDebouncedParams(params), 200, [params]);

  const {
    isError: isMembersError,
    isLoading,
    isFetching,
    isPlaceholderData,
    data: members,
  } = useQuery<Page<ApiCommunityMemberOverview>>({
    queryKey: [
      QueryKey.COMMUNITY_MEMBERS_TOP,
      {
        page: debouncedParams.page,
        pageSize: debouncedParams.page_size,
        sort: debouncedParams.sort,
        sortDirection: debouncedParams.sort_direction,
        groupId: debouncedParams.group_id,
        viewerIdentityKey,
      },
    ],
    queryFn: async () =>
      await commonApiFetch<
        Page<ApiCommunityMemberOverview>,
        CommunityMembersQuery
      >({
        endpoint: `community-members/top`,
        params: debouncedParams,
      }),
    placeholderData: (previousData, previousQuery) => {
      const previousScope = previousQuery?.queryKey[1] as
        | {
            readonly groupId?: unknown;
            readonly viewerIdentityKey?: unknown;
          }
        | undefined;
      return previousScope?.groupId === debouncedParams.group_id &&
        previousScope?.viewerIdentityKey === viewerIdentityKey
        ? previousData
        : undefined;
    },
  });

  const updateFields = useCallback(
    (updateItems: QueryUpdateInput[], lowerCase: boolean = true): void => {
      const queryString = createQueryString(updateItems, lowerCase);
      const path = queryString ? `${pathname}?${queryString}` : pathname;
      const currentPath = searchParams.toString()
        ? `${pathname}?${searchParams}`
        : pathname;
      if (path && path !== currentPath) {
        router.replace(path + globalThis.location.hash);
      }
    },
    [createQueryString, pathname, router, searchParams]
  );

  const setSortBy = async (
    sortBy: ApiCommunityMembersSortOption
  ): Promise<void> => {
    const items: QueryUpdateInput[] = [
      {
        name: "sortBy",
        value: sortBy,
      },
      {
        name: "sortDirection",
        value: calculateSortDirection({
          newSortBy: sortBy,
          currentSortBy: debouncedParams.sort,
          currentSortDirection: debouncedParams.sort_direction,
        }),
      },
      {
        name: "page",
        value: "1",
      },
    ];
    await updateFields(items);
  };

  useEffect(() => {
    const urlGroup = params.group_id ?? null;
    const stateGroup = activeGroupId ?? null;
    if (urlGroup === stateGroup) return;

    const items: QueryUpdateInput[] = [
      {
        name: "group",
        value: stateGroup,
      },
      {
        name: "page",
        value: "1",
      },
    ];
    updateFields(items, false);
  }, [activeGroupId, params.group_id, updateFields]);

  const setPage = useCallback(
    (page: number): void => {
      const items: QueryUpdateInput[] = [
        {
          name: "page",
          value: page.toString(),
        },
      ];
      updateFields(items);
    },
    [updateFields]
  );

  const totalPages = Math.max(
    1,
    Math.ceil((members?.count ?? 0) / debouncedParams.page_size)
  );
  const canCorrectPage =
    params === debouncedParams &&
    !isLoading &&
    !isFetching &&
    !isMembersError &&
    !isPlaceholderData &&
    Boolean(members);

  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- A settled server result can shrink pagination after Back or a background refresh, without a user event.
    if (canCorrectPage && debouncedParams.page > totalPages)
      setPage(totalPages);
  }, [canCorrectPage, debouncedParams.page, totalPages, setPage]);

  const goToNerd = () => router.push("/network/nerd");

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [filterView, setFilterView] = useState<GroupCriteriaView | null>(null);
  const showFilterBack = !centeredFilterModal && filterView !== null;
  const [mobileSortOpen, setMobileSortOpen] = useState(false);

  const hasCustomSort =
    params.sort !== defaultSortBy ||
    params.sort_direction !== defaultSortDirection;
  const hasMemberContent = Boolean(members?.data.length);
  const showMembersSkeleton =
    !hasMemberContent && (isLoading || isFetching || !members);

  let membersContent: ReactNode = null;
  if (isMembersError && debouncedParams.group_id) {
    membersContent = (
      <output className="tw-m-0 tw-block tw-rounded-lg tw-border tw-border-solid tw-border-white/5 tw-bg-iron-950 tw-p-3 tw-text-sm tw-leading-5 tw-text-iron-400">
        {t(locale, "network.groupInspection.membersUnavailable")}
      </output>
    );
  } else if (showMembersSkeleton) {
    membersContent = <CommunityMembersTableSkeleton />;
  } else if (members) {
    membersContent = (
      <>
        <div className="sm:tw-max-w-full sm:tw-overflow-x-auto sm:tw-overscroll-x-contain">
          <CommunityMembersTable
            members={members.data}
            activeSort={params.sort}
            sortDirection={params.sort_direction}
            page={members.page}
            pageSize={params.page_size}
            isLoading={isFetching}
            onSort={setSortBy}
          />
        </div>
        {totalPages > 1 && (
          <CommonTablePagination
            currentPage={members.page}
            setCurrentPage={setPage}
            totalPages={totalPages}
            haveNextPage={members.next}
            small={false}
            loading={isLoading}
          />
        )}
      </>
    );
  }

  return (
    <div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2">
          <h1
            className={`${NETWORK_PAGE_TITLE_CLASSES} tw-min-w-0 [overflow-wrap:anywhere]`}
          >
            {title}
          </h1>
          <div className="tw-flex tw-flex-shrink-0 tw-items-center tw-gap-1 tw-rounded-lg tw-bg-iron-900/75 tw-p-1 tw-shadow-lg tw-shadow-black/30 tw-ring-1 tw-ring-inset tw-ring-white/10">
            <NetworkHeaderActionButton
              active={!!activeGroupId}
              expanded={mobileFilterOpen}
              hasPopup
              onClick={() => {
                setFilterView(null);
                setMobileFilterOpen(true);
              }}
              label={t(locale, "network.actions.openFilters")}
            >
              <FunnelIcon className="tw-size-4" aria-hidden="true" />
              <span className="tw-hidden sm:tw-inline">
                {t(locale, "network.groupFilter.filter")}
              </span>
            </NetworkHeaderActionButton>
            <div className="sm:tw-hidden">
              <NetworkHeaderActionButton
                active={hasCustomSort}
                compact
                expanded={mobileSortOpen}
                hasPopup
                onClick={() => setMobileSortOpen(true)}
                label={t(locale, "network.actions.openSort")}
              >
                <BarsArrowDownIcon className="tw-size-4" />
              </NetworkHeaderActionButton>
            </div>
          </div>
        </div>
        <div className="tw-ml-auto tw-flex tw-min-w-0 tw-items-center">
          <div className="tw-flex tw-min-w-0 tw-items-center tw-rounded-lg tw-bg-iron-900/75 tw-p-1 tw-shadow-lg tw-shadow-black/30 tw-ring-1 tw-ring-inset tw-ring-white/10">
            <NetworkHeaderActionButton
              label={t(locale, "network.actions.openNerd")}
              onClick={goToNerd}
            >
              <span className="tw-min-w-0 [overflow-wrap:anywhere]">
                {t(locale, "networkBrowse.members.nerdViewLabel")}
              </span>
              <ChevronRightIcon className="-tw-mr-0.5 tw-h-3.5 tw-w-3.5 tw-flex-shrink-0 tw-text-iron-500 tw-transition tw-duration-200 tw-ease-out group-hover:tw-translate-x-0.5 group-hover:tw-text-iron-200" />
            </NetworkHeaderActionButton>
          </div>
        </div>
      </div>
      {activeGroupId && (
        <>
          <CommunityMembersGroupDetails
            groupId={activeGroupId}
            onClose={() => setActiveGroupId(null)}
            viewerIdentityKey={viewerIdentityKey}
          />
          <h2 className="tw-mb-0 tw-mt-5 !tw-text-lg !tw-font-semibold !tw-leading-6 !tw-text-iron-50">
            {t(locale, "network.groupInspection.membersTitle")}
          </h2>
        </>
      )}
      <div className="tailwind-scope tw-mt-2 tw-flow-root lg:tw-mt-3">
        {membersContent}
      </div>

      <MobileWrapperDialog
        title={
          showFilterBack ? undefined : t(locale, "network.groupFilter.title")
        }
        ariaLabel={t(locale, "network.groupFilter.title")}
        onBack={showFilterBack ? () => setFilterView(null) : undefined}
        showHeaderDivider={false}
        isOpen={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        tall
        tabletModal={centeredFilterModal}
        maxWidthClass="md:tw-max-w-2xl lg:tw-max-w-5xl"
        fixedHeight
        fitVisualViewport
        noPadding
        enableDragToClose
        showHeaderCloseButton
        surfaceClassName={`[--mobile-wrapper-dialog-resting-height:calc(100dvh-4rem)] tw-bg-iron-950 tw-ring-1 tw-ring-inset tw-ring-iron-800 tw-shadow-2xl tw-shadow-black/60 ${centeredFilterModal ? "lg:!tw-h-[min(44rem,calc(100dvh-4rem))]" : ""}`}
        titleClassName="tw-text-base !tw-font-semibold !tw-text-iron-100 tw-tracking-tight"
        headerClassName="tw-shrink-0 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-2"
        headerCloseButtonClassName="!tw-size-11 max-md:!tw-inline-flex"
      >
        <CommunityMembersGroupFilter
          view={centeredFilterModal ? (filterView ?? "identities") : filterView}
          onViewChange={setFilterView}
          mobileNavigation={!centeredFilterModal}
          activeGroupId={activeGroupId}
          onGroupChange={(group) => {
            setActiveGroupId(group?.id ?? null);
            setMobileFilterOpen(false);
          }}
        />
      </MobileWrapperDialog>

      <MobileWrapperDialog
        title={t(locale, "rememes.sorting.filterLabel")}
        isOpen={mobileSortOpen}
        onClose={() => setMobileSortOpen(false)}
        noPadding
        enableDragToClose
        showHeaderCloseButton
        surfaceClassName="tw-bg-iron-950 tw-ring-1 tw-ring-inset tw-ring-iron-800 tw-shadow-2xl tw-shadow-black/60"
        titleClassName="tw-text-base !tw-font-bold !tw-text-white tw-tracking-tight"
        headerClassName={NETWORK_DIALOG_HEADER_CLASS_NAME}
        headerCloseButtonClassName="-tw-mt-1"
      >
        <CommunityMembersMobileSortContent
          activeSort={params.sort}
          sortDirection={params.sort_direction}
          onSort={(sort) => {
            setSortBy(sort);
          }}
        />
      </MobileWrapperDialog>
    </div>
  );
}
