import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useId } from "react";
import { SortDirection } from "@/entities/ISort";
import { ApiCommunityMembersSortOption } from "@/generated/models/ApiCommunityMembersSortOption";
import CommonTableSortIcon from "@/components/user/utils/icons/CommonTableSortIcon";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";

export default function CommunityMembersMobileSortContent({
  activeSort,
  sortDirection,
  onSort,
}: {
  readonly activeSort: ApiCommunityMembersSortOption;
  readonly sortDirection: SortDirection;
  readonly onSort: (sort: ApiCommunityMembersSortOption) => void;
}) {
  const locale = useBrowserLocale();
  const directionId = useId();
  const sortOptions: { value: ApiCommunityMembersSortOption; label: string }[] =
    [
      {
        value: ApiCommunityMembersSortOption.Level,
        label: t(locale, "network.groupFilter.level"),
      },
      { value: ApiCommunityMembersSortOption.Tdh, label: "TDH" },
      { value: ApiCommunityMembersSortOption.Rep, label: "REP" },
      { value: ApiCommunityMembersSortOption.Cic, label: "NIC" },
    ];
  return (
    <div className="tw-px-4 tw-py-4">
      <div className="tw-flex tw-flex-col tw-gap-2">
        {sortOptions.map((option) => {
          const isActive = activeSort === option.value;
          const arrowDirection = isActive ? sortDirection : SortDirection.DESC;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              aria-describedby={isActive ? directionId : undefined}
              onClick={() => onSort(option.value)}
              className={`tw-group tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-1.5 tw-rounded-lg tw-border tw-border-solid tw-border-transparent tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-transition tw-duration-150 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-500 active:tw-scale-[0.99] ${getDropdownOptionStateClasses(isActive)}`}
            >
              <span>{option.label}</span>
              {isActive && (
                <span hidden id={directionId}>
                  {t(
                    locale,
                    sortDirection === SortDirection.ASC
                      ? "theMemes.sorting.ascendingLabel"
                      : "theMemes.sorting.descendingLabel"
                  )}
                </span>
              )}
              <CommonTableSortIcon
                direction={arrowDirection}
                isActive={isActive}
                activeClassName={DROPDOWN_CHECKMARK_CLASSES}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
