"use client";

import { useEffect, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { SortDirection } from "@/entities/ISort";
import CommonTableSortIcon from "@/components/user/utils/icons/CommonTableSortIcon";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import { ApiCommunityMembersSortOption } from "@/generated/models/ApiCommunityMembersSortOption";

export default function CommunityMembersTableHeaderSortableContent({
  sort,
  activeSort,
  sortDirection,
  hoveringOption,
  isLoading,
}: {
  readonly sort: ApiCommunityMembersSortOption;
  readonly activeSort: ApiCommunityMembersSortOption;
  readonly sortDirection: SortDirection;
  readonly hoveringOption: ApiCommunityMembersSortOption | null;
  readonly isLoading: boolean;
}) {
  const locale = useBrowserLocale();
  const titles: Record<string, string> = {
    [ApiCommunityMembersSortOption.Display]: t(
      locale,
      "headerUserMenu.profile"
    ),
    [ApiCommunityMembersSortOption.Level]: t(
      locale,
      "network.groupFilter.level"
    ),
    [ApiCommunityMembersSortOption.Tdh]: "TDH",
    [ApiCommunityMembersSortOption.Rep]: "REP",
    [ApiCommunityMembersSortOption.Cic]: "NIC",
  };
  const isActive = sort === activeSort;
  const direction = isActive ? sortDirection : SortDirection.DESC;

  const [rotate, setRotate] = useState<boolean>(false);
  useEffect(() => setRotate(false), [sortDirection]);
  useEffect(
    () => setRotate(isActive && hoveringOption === sort),
    [hoveringOption, isActive, sort]
  );
  const showLoader = isLoading && isActive;
  return (
    <span className="tw-inline-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-align-middle">
      <span
        className={`${
          isActive ? "tw-text-primary-400" : "group-hover:tw-text-iron-200"
        } tw-transition tw-duration-300 tw-ease-out`}
      >
        {titles[sort]}
      </span>
      {showLoader ? (
        <span className="tw-flex tw-items-center">
          <CircleLoader size={CircleLoaderSize.SMALL} />
        </span>
      ) : (
        <span className="tw-flex tw-items-center">
          <CommonTableSortIcon
            direction={direction}
            isActive={isActive}
            shouldRotate={rotate}
          />
        </span>
      )}
    </span>
  );
}
