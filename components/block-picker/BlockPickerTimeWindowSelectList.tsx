import { ListboxOption, ListboxOptions } from "@headlessui/react";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import type { BlockPickerTimeWindow } from "@/app/tools/block-finder/page.client";

export default function BlockPickerTimeWindowSelectList({
  options,
}: Readonly<{
  options: readonly {
    readonly title: string;
    readonly value: BlockPickerTimeWindow;
  }[];
}>) {
  return (
    <ListboxOptions
      as="ul"
      modal={false}
      className={`${DROPDOWN_LISTBOX_FOCUS_CLASSES} tw-absolute tw-z-20 tw-mt-1 tw-max-h-60 tw-w-full tw-list-none tw-overflow-auto tw-rounded-lg tw-bg-iron-900 tw-py-2 tw-pl-1.5 tw-pr-1.5 tw-text-base tw-text-iron-200 tw-shadow-xl tw-ring-1 tw-ring-inset tw-ring-iron-700/60 sm:tw-text-sm`}
    >
      {options.map((option) => (
        <ListboxOption
          as="li"
          key={option.value}
          value={option.value}
          className={({ selected }) =>
            `tw-group tw-relative tw-cursor-pointer tw-select-none tw-rounded-lg tw-py-2.5 tw-pl-3 tw-pr-9 tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none ${getDropdownOptionStateClasses(selected)}`
          }
        >
          {({ selected }) => (
            <span className="tw-flex tw-items-center tw-justify-between">
              <span className="tw-block tw-truncate tw-font-normal">
                {option.title}
              </span>
              {selected && (
                <span className="tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-4">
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
            </span>
          )}
        </ListboxOption>
      ))}
    </ListboxOptions>
  );
}
