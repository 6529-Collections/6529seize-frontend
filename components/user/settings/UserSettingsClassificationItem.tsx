"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_SELECTED_OPTION_CLASSES,
  DROPDOWN_OPTION_ACTIVE_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { profileClassificationLabel } from "@/components/user/utils/profile/profileClassificationLabel";
import type { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import type { KeyboardEventHandler } from "react";

export default function UserSettingsClassificationItem({
  classification,
  selected,
  onClassification,
  onKeyDown,
}: {
  readonly selected: ApiProfileClassification | null;
  readonly classification: ApiProfileClassification;
  readonly onClassification: (classification: ApiProfileClassification) => void;
  readonly onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
}) {
  const locale = useBrowserLocale();
  const isActive = classification === selected;

  return (
    <li>
      <button
        type="button"
        aria-current={isActive ? "true" : undefined}
        onKeyDown={onKeyDown}
        onClick={() => onClassification(classification)}
        className={`tw-flex tw-w-full tw-cursor-pointer tw-select-none tw-items-center tw-justify-between tw-rounded-lg tw-border-0 tw-p-2.5 tw-text-left tw-transition-colors tw-duration-150 focus:tw-outline-none focus-visible:tw-bg-iron-800 focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 ${DROPDOWN_OPTION_ACTIVE_CLASSES} ${isActive ? DROPDOWN_SELECTED_OPTION_CLASSES : "tw-bg-transparent tw-text-iron-200"}`}
      >
        <span className="tw-text-sm tw-font-medium">
          {profileClassificationLabel(locale, classification)}
        </span>
        {isActive && (
          <svg
            className={`tw-ml-2 tw-h-5 tw-w-5 ${DROPDOWN_CHECKMARK_CLASSES}`}
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M20 6L9 17L4 12"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
    </li>
  );
}
