"use client";

import { Label, ListboxButton } from "@headlessui/react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import {
  getDropdownTriggerClasses,
  DROPDOWN_CHEVRON_CLASSES,
} from "./dropdownTriggerStyles";

export default function LabeledListboxButton({
  label,
  value,
}: Readonly<{ label: string; value: string }>) {
  return (
    <>
      <Label className="tw-block tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-200">
        {label}
      </Label>
      <ListboxButton
        type="button"
        className={`${getDropdownTriggerClasses({ variant: "regular", metrics: { x: 14, y: 12, right: 36, text: "base", leading: "responsive" } })} tw-relative tw-mt-1.5 tw-flex tw-w-full tw-items-center tw-caret-primary-400`}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.click();
          }
        }}
      >
        {({ open }) => (
          <>
            <span className="tw-block tw-truncate">{value}</span>
            <ChevronDownIcon
              aria-hidden="true"
              className={`${DROPDOWN_CHEVRON_CLASSES} tw-absolute tw-right-3.5 tw-transition-transform tw-duration-200 ${open ? "tw-rotate-180" : ""} motion-reduce:tw-transition-none`}
            />
          </>
        )}
      </ListboxButton>
    </>
  );
}
