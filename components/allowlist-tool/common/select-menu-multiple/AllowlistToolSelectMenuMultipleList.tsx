"use client";

import type { KeyboardEvent, Ref } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/allowlist-picker";
import { DROPDOWN_PANEL_SURFACE_CLASSES } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import type { AllowlistToolSelectMenuMultipleOption } from "./AllowlistToolSelectMenuMultiple";
import AllowlistToolSelectMenuMultipleListItem from "./AllowlistToolSelectMenuMultipleListItem";

function moveFocus(event: KeyboardEvent<HTMLUListElement>) {
  const options =
    event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]');
  if (!(event.target instanceof HTMLElement)) return;
  const index = Array.from(options).indexOf(event.target);
  if (index < 0) return;
  const destinations: Record<string, number> = {
    ArrowDown: index + 1,
    ArrowUp: index - 1,
    Home: 0,
    End: options.length - 1,
  };
  const next = destinations[event.key];
  if (next === undefined) return;
  event.preventDefault();
  options[next]?.focus();
}

export default function AllowlistToolSelectMenuList({
  id,
  ref,
  "aria-labelledby": labelId,
  options,
  selectedOptions,
  toggleSelectedOption,
}: {
  readonly id: string;
  readonly ref: Ref<HTMLUListElement>;
  readonly "aria-labelledby": string;
  options: AllowlistToolSelectMenuMultipleOption[];
  selectedOptions: AllowlistToolSelectMenuMultipleOption[];
  toggleSelectedOption: (option: AllowlistToolSelectMenuMultipleOption) => void;
}) {
  const locale = useBrowserLocale();
  return (
    <ul
      id={id}
      ref={ref}
      onKeyDown={moveFocus}
      className={`${DROPDOWN_PANEL_SURFACE_CLASSES} tw-absolute tw-z-10 tw-mt-1 tw-max-h-60 tw-w-full tw-list-none tw-overflow-auto tw-py-2 tw-pl-1.5 tw-pr-1.5 tw-text-base tw-ring-inset focus:tw-outline-none sm:tw-text-sm`}
      role="listbox"
      aria-labelledby={labelId}
      aria-multiselectable="true"
    >
      {!!options.length &&
        options.map((option) => (
          <AllowlistToolSelectMenuMultipleListItem
            option={option}
            selectedOptions={selectedOptions}
            toggleSelectedOption={toggleSelectedOption}
            key={option.value}
          />
        ))}
      {options.length === 0 && (
        <li
          role="option"
          aria-disabled="true"
          aria-selected="false"
          tabIndex={-1}
          className="tw-p-2 tw-text-iron-300"
        >
          {t(locale, "allowlist.multiselect.empty")}
        </li>
      )}
    </ul>
  );
}
