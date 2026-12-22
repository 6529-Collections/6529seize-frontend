"use client";

import {
  PROFILE_ACTIVITY_BODY,
  PROFILE_ACTIVITY_EMPHASIS,
} from "@/components/profile-activity/profileActivityTypography";

import { useSearchParams } from "next/navigation";
import type { ProfileActivityLogProxyActionChanged } from "@/entities/IProfile";
import ProfileActivityLogItemAction from "./utils/ProfileActivityLogItemAction";
import { USER_PAGE_TAB_IDS } from "@/components/user/layout/userTabs.config";
import CommonProfileLink from "@/components/user/utils/CommonProfileLink";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import "@/i18n/namespaces/profile-display";
import { getProxyActionLabel } from "./ProfileActivityLogProxyAction";
import { formatDate, formatNumber } from "@/i18n/format";

export default function ProfileActivityLogProxyActionChange({
  log,
}: {
  readonly log: ProfileActivityLogProxyActionChanged;
}) {
  const locale = useBrowserLocale();
  const searchParams = useSearchParams();
  const handleOrWallet = log.target_profile_handle ?? "";
  const isCurrentUser =
    (searchParams?.get("user") as string)?.toLowerCase() ===
    handleOrWallet.toLowerCase();

  const tabTarget = USER_PAGE_TAB_IDS.PROXY;

  const getChangedParamName = () => {
    if (log.contents.end_time !== undefined) {
      return "end time to";
    }
    if (log.contents.credit_amount !== undefined) {
      return "credit amount to";
    }
    return "";
  };

  const getChangeParamValue = () => {
    if (log.contents.end_time !== undefined) {
      return log.contents.end_time
        ? formatDate(locale, log.contents.end_time, {
            dateStyle: "short",
            timeStyle: "medium",
          })
        : t(locale, "profileDisplay.activity.indefinite");
    }
    if (log.contents.credit_amount !== undefined) {
      return formatNumber(locale, log.contents.credit_amount, {
        maximumFractionDigits: 20,
      });
    }
    return "";
  };

  return (
    <>
      <ProfileActivityLogItemAction action="changed" />
      <CommonProfileLink
        handleOrWallet={handleOrWallet}
        isCurrentUser={isCurrentUser}
        tabTarget={tabTarget}
        textClassName={`tw-text-sm lg:tw-text-base tw-font-semibold tw-text-iron-100 ${PROFILE_ACTIVITY_EMPHASIS}`}
      />
      <ProfileActivityLogItemAction action="proxy" />
      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {getProxyActionLabel(locale, log.contents.type)}
      </span>
      <ProfileActivityLogItemAction action={getChangedParamName()} />
      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {getChangeParamValue()}
      </span>
    </>
  );
}
