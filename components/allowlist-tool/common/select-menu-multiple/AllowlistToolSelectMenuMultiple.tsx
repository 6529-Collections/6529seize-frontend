"use client";

import {
  getDropdownTriggerClasses,
  DROPDOWN_CHEVRON_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { motion, useAnimate } from "framer-motion";
import { useEffect, useRef, useCallback } from "react";
import { useDropdownDisclosure } from "@/components/utils/select/dropdown/useDropdownDisclosure";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import AllowlistToolAnimationWrapper from "../animation/AllowlistToolAnimationWrapper";
import AllowlistToolSelectMenuMultipleList from "./AllowlistToolSelectMenuMultipleList";

export interface AllowlistToolSelectMenuMultipleOption {
  title: string;
  subTitle: string | null;
  value: string;
}

function focusInitialOption(list: HTMLUListElement | null) {
  const target =
    list?.querySelector<HTMLElement>('[aria-selected="true"]') ??
    list?.querySelector<HTMLElement>('[role="option"]');
  target?.focus();
}

export default function AllowlistToolSelectMenuMultiple({
  label,
  placeholder,
  selectedOptions,
  toggleSelectedOption,
  options,
  allSelectedTitle,
  someSelectedTitleSuffix,
}: {
  label: string;
  placeholder: string;
  selectedOptions: AllowlistToolSelectMenuMultipleOption[];
  toggleSelectedOption: (option: AllowlistToolSelectMenuMultipleOption) => void;
  options: AllowlistToolSelectMenuMultipleOption[];
  allSelectedTitle: string;
  someSelectedTitleSuffix: string;
}) {
  const optionsRef = useRef<HTMLUListElement>(null);
  const {
    isOpen,
    setIsOpen,
    labelId,
    valueId,
    rootProps,
    triggerProps,
    optionsProps,
  } = useDropdownDisclosure(optionsRef);
  const [iconScope, animateIcon] = useAnimate();
  const locale = useBrowserLocale();
  useEffect(() => {
    if (isOpen) {
      animateIcon(iconScope.current, { rotate: 180 });
    } else {
      animateIcon(iconScope.current, { rotate: 0 });
    }
  });

  const attachOptions = useCallback((list: HTMLUListElement | null) => {
    optionsRef.current = list;
    focusInitialOption(list);
  }, []);

  const selectedCount = selectedOptions.length;
  let title = placeholder;
  if (selectedCount === 1) {
    title = selectedOptions[0]!.title;
  } else if (selectedCount > 1) {
    title =
      selectedCount === options.length
        ? allSelectedTitle
        : `${formatNumber(locale, selectedCount)} ${someSelectedTitleSuffix}`;
  }

  return (
    <div {...rootProps}>
      <span
        id={labelId}
        className="tw-block tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-100"
      >
        {label}
      </span>
      <div className="tw-relative tw-mt-1.5">
        <button
          {...triggerProps}
          type="button"
          className={`${getDropdownTriggerClasses({ variant: "regular", metrics: { x: 14, y: 12, right: 36, text: "base", leading: "responsive" } })} tw-relative tw-flex tw-w-full tw-items-center tw-caret-primary-400`}
          aria-haspopup="listbox"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (isOpen) focusInitialOption(optionsRef.current);
              else setIsOpen(true);
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((open) => !open);
          }}
        >
          <span id={valueId} className="tw-block tw-truncate">
            {title}
          </span>
          <span className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-3.5">
            <svg
              aria-hidden="true"
              ref={iconScope}
              className={DROPDOWN_CHEVRON_CLASSES}
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M6 9L12 15L18 9"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>
        <div inert={!isOpen}>
          <AllowlistToolAnimationWrapper>
            {isOpen && (
              <motion.div
                className="tw-absolute tw-right-0 tw-mt-1 tw-w-full tw-origin-top-right tw-rounded-lg tw-bg-iron-900 tw-shadow-xl tw-ring-1 tw-ring-black tw-ring-opacity-5"
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.2 }}
              >
                <AllowlistToolSelectMenuMultipleList
                  options={options}
                  ref={attachOptions}
                  {...optionsProps}
                  toggleSelectedOption={toggleSelectedOption}
                  selectedOptions={selectedOptions}
                />
              </motion.div>
            )}
          </AllowlistToolAnimationWrapper>
        </div>
      </div>
    </div>
  );
}
