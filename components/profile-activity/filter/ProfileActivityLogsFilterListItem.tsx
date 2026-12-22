"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { PROFILE_ACTIVITY_TYPE_TO_TEXT } from "@/entities/IProfile";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { type MessageKey, t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import { ProfileActivityLogType } from "@/types/enums";
import ProfileActivityLogsIcon from "../icons/ProfileActivityLogsIcon";

const typeMessages = {
  [ProfileActivityLogType.RATING_EDIT]: "profileDisplay.activity.typeRating",
  [ProfileActivityLogType.HANDLE_EDIT]: "profileDisplay.activity.typeHandle",
  [ProfileActivityLogType.CLASSIFICATION_EDIT]:
    "user.profileHeader.edit.classification",
  [ProfileActivityLogType.SOCIALS_EDIT]:
    "profileDisplay.activity.typeSocialMediaAccount",
  [ProfileActivityLogType.NFT_ACCOUNTS_EDIT]: "profileDisplay.nftAccount",
  [ProfileActivityLogType.CONTACTS_EDIT]: "profileDisplay.activity.typeContact",
  [ProfileActivityLogType.SOCIAL_VERIFICATION_POST_EDIT]:
    "profileDisplay.activity.typeSocialMediaVerificationPost",
  [ProfileActivityLogType.BANNER_1_EDIT]: "profileDisplay.activity.typeBanner1",
  [ProfileActivityLogType.BANNER_2_EDIT]: "profileDisplay.activity.typeBanner2",
  [ProfileActivityLogType.PFP_EDIT]:
    "profileDisplay.activity.typeProfilePicture",
  [ProfileActivityLogType.PROFILE_ARCHIVED]:
    "profileDisplay.activity.typeProfileArchived",
  [ProfileActivityLogType.GENERAL_CIC_STATEMENT_EDIT]: "profileDisplay.about",
  [ProfileActivityLogType.PROXY_CREATED]:
    "profileDisplay.activity.typeProxyCreated",
  [ProfileActivityLogType.PROXY_ACTION_CREATED]:
    "profileDisplay.activity.typeProxyActionCreated",
  [ProfileActivityLogType.PROXY_ACTION_STATE_CHANGED]:
    "profileDisplay.activity.typeProxyActionStateChanged",
  [ProfileActivityLogType.PROXY_ACTION_CHANGED]:
    "profileDisplay.activity.typeProxyActionChanged",
  [ProfileActivityLogType.DROP_COMMENT]:
    "profileDisplay.activity.typeDropComment",
  [ProfileActivityLogType.DROP_RATING_EDIT]:
    "profileDisplay.activity.typeDropRating",
  [ProfileActivityLogType.DROP_CREATED]:
    "profileDisplay.activity.typeDropCreated",
  [ProfileActivityLogType.PROXY_DROP_RATING_EDIT]:
    "profileDisplay.activity.typeProxyDropRating",
} as const satisfies Record<ProfileActivityLogType, MessageKey>;

export function getActivityTypeLabel(
  locale: SupportedLocale,
  type: ProfileActivityLogType
) {
  if (!Object.hasOwn(PROFILE_ACTIVITY_TYPE_TO_TEXT, type)) return "";
  return t(locale, typeMessages[type]);
}

export default function ProfileActivityLogsFilterListItem({
  itemType,
  selectedItems,
  setSelected,
}: {
  readonly itemType: ProfileActivityLogType;
  readonly selectedItems: ProfileActivityLogType[];
  readonly setSelected: (selected: ProfileActivityLogType) => void;
}) {
  const locale = useBrowserLocale();
  const isSelected = selectedItems.includes(itemType);

  return (
    <li>
      <button
        type="button"
        aria-pressed={isSelected}
        className={`tw-group tw-flex tw-min-h-11 tw-w-full tw-cursor-pointer tw-select-none tw-items-center tw-gap-3 tw-rounded-lg tw-border-none tw-px-2.5 tw-py-2 tw-text-left tw-transition-colors tw-duration-150 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400 motion-reduce:tw-transition-none ${getDropdownOptionStateClasses(isSelected)}`}
        onClick={() => setSelected(itemType)}
      >
        <span className="tw-flex tw-h-8 tw-w-8 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-bg-white/[0.04] tw-ring-1 tw-ring-inset tw-ring-white/[0.06]">
          <ProfileActivityLogsIcon logType={itemType} />
        </span>
        <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-sm tw-font-medium">
          {getActivityTypeLabel(locale, itemType)}
        </span>
        <span
          className={`tw-inline-flex tw-h-5 tw-w-5 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-ring-1 tw-ring-inset tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none ${
            isSelected
              ? `${DROPDOWN_CHECKMARK_CLASSES} tw-bg-iron-800 tw-ring-white/10`
              : "tw-bg-transparent tw-text-transparent tw-ring-white/10"
          }`}
          aria-hidden="true"
        >
          {isSelected && (
            <svg
              className="tw-h-3.5 tw-w-3.5"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                clipRule="evenodd"
              />
            </svg>
          )}
        </span>
      </button>
    </li>
  );
}
