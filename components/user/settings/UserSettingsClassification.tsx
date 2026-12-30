"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import {
  getDropdownTriggerClasses,
  DROPDOWN_CHEVRON_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";

import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useClickAway } from "react-use";
import UserSettingsClassificationItem from "./UserSettingsClassificationItem";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { profileClassificationLabel } from "@/components/user/utils/profile/profileClassificationLabel";
import clsx from "clsx";

export default function UserSettingsClassification({
  selected,
  onSelect,
  inlineOptions,
  compact = false,
}: {
  readonly compact?: boolean;
  readonly selected: ApiProfileClassification;
  readonly onSelect: (selected: ApiProfileClassification) => void;
  readonly inlineOptions?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  const [isOpen, setIsOpen] = useState(false);
  const toggleOpen = () => setIsOpen((open) => !open);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useClickAway(listRef, () => setIsOpen(false));
  const dismissOptions = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!isOpen || event.key !== "Escape" || event.nativeEvent.isComposing)
      return;
    event.preventDefault();
    event.stopPropagation();
    triggerRef.current?.focus();
    setIsOpen(false);
  };

  const onClassification = (value: ApiProfileClassification) => {
    onSelect(value);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const classifications = Object.values(ApiProfileClassification);
  const title = profileClassificationLabel(locale, selected);
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const optionsId = `${id}-options`;

  return (
    <div
      className="tw-relative tw-max-w-full"
      ref={listRef}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setIsOpen(false);
      }}
    >
      <div
        id={labelId}
        className={`tw-block tw-text-sm tw-font-medium tw-leading-5 ${compact ? "tw-text-iron-100" : "tw-text-iron-200"}`}
      >
        {t(locale, "profileDisplay.category.classification")}
      </div>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        onKeyDown={dismissOptions}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? optionsId : undefined}
        className={`${getDropdownTriggerClasses({ variant: "regular", metrics: compact ? { minHeight: 44, x: 12, y: 10, text: "responsive" } : { x: 16, y: 12, text: "base" } })} tw-mt-2 tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-2 tw-text-left`}
      >
        <span id={valueId}>{title}</span>
        <svg
          className={`${DROPDOWN_CHEVRON_CLASSES} tw-transition-transform tw-duration-150 motion-reduce:tw-transition-none ${
            isOpen ? "tw-rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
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
      </button>

      <LazyMotion features={domAnimation}>
        <AnimatePresence mode="wait" initial={false}>
          {isOpen && (
            <m.div
              className={clsx(
                "tw-right-0 tw-z-30 tw-mt-2 tw-w-full tw-origin-top-right tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-shadow-2xl tw-shadow-black/50",
                inlineOptions ? "tw-relative" : "tw-absolute",
                compact && !inlineOptions && "tw-top-full"
              )}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <div className="tw-max-h-[calc(280px_-_5vh)] tw-overflow-y-auto tw-overflow-x-hidden tw-p-1.5 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300">
                <ul
                  id={optionsId}
                  className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0"
                >
                  {classifications.map((classification) => (
                    <UserSettingsClassificationItem
                      key={classification}
                      classification={classification}
                      selected={selected}
                      onClassification={onClassification}
                      onKeyDown={dismissOptions}
                    />
                  ))}
                </ul>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </LazyMotion>
    </div>
  );
}
