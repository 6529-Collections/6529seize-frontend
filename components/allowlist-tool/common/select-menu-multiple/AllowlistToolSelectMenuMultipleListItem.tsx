"use client";

import {
  getDropdownOptionStateClasses,
  DROPDOWN_CHECKMARK_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import type { AllowlistToolSelectMenuMultipleOption } from "./AllowlistToolSelectMenuMultiple";

export default function AllowlistToolSelectMenuListItem({
  option,
  selectedOptions,
  toggleSelectedOption,
}: {
  option: AllowlistToolSelectMenuMultipleOption;
  selectedOptions: AllowlistToolSelectMenuMultipleOption[];
  toggleSelectedOption: (option: AllowlistToolSelectMenuMultipleOption) => void;
}) {
  const isSelected = selectedOptions.some(
    (item) => item.value === option.value
  );

  return (
    <li role="none">
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.stopPropagation();
          toggleSelectedOption(option);
        }}
        className={`${getDropdownOptionStateClasses(isSelected)} tw-group tw-relative tw-flex tw-min-h-11 tw-w-full tw-cursor-pointer tw-select-none tw-rounded-lg tw-border-0 tw-py-2.5 tw-pl-3 tw-pr-9 tw-text-left tw-ease-out focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400`}
        role="option"
        aria-selected={isSelected}
      >
        <span className="tw-flex tw-w-full tw-items-center tw-justify-between tw-pr-4">
          <span className="tw-block tw-truncate tw-font-normal">
            {option.title}
          </span>
          {option.subTitle && (
            <span className="tw-block tw-truncate tw-text-xs tw-font-light tw-text-iron-500 tw-transition tw-duration-300 tw-ease-out group-hover:tw-text-iron-400">
              {option.subTitle}
            </span>
          )}
        </span>

        {isSelected && (
          <span className="tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-4 tw-text-white">
            <svg
              className={`tw-h-5 tw-w-5 ${DROPDOWN_CHECKMARK_CLASSES}`}
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                clipRule="evenodd"
              />
            </svg>
          </span>
        )}
      </button>
    </li>
  );
}
