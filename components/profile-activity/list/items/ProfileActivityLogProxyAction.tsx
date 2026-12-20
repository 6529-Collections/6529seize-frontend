"use client";

import {
  PROFILE_ACTIVITY_BODY,
  PROFILE_ACTIVITY_EMPHASIS,
} from "@/components/profile-activity/profileActivityTypography";

import { useSearchParams } from "next/navigation";
import type { ProfileActivityLogProxyActionCreated } from "@/entities/IProfile";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { PROFILE_PROXY_ACTION_LABELS } from "@/entities/IProxy";
import type { SupportedLocale } from "@/i18n/locales";
import CommonProfileLink from "@/components/user/utils/CommonProfileLink";
import ProfileActivityLogItemAction from "./utils/ProfileActivityLogItemAction";
import { USER_PAGE_TAB_IDS } from "@/components/user/layout/userTabs.config";

export function getProxyActionLabel(
  locale: SupportedLocale,
  type: keyof typeof PROFILE_PROXY_ACTION_LABELS
) {
  return Object.hasOwn(PROFILE_PROXY_ACTION_LABELS, type)
    ? t(locale, `user.proxy.action.${type}`)
    : "";
}

export default function ProfileActivityLogProxyAction({
  log,
}: {
  readonly log: ProfileActivityLogProxyActionCreated;
}) {
  const locale = useBrowserLocale();
  const searchParams = useSearchParams();
  const handleOrWallet = log.target_profile_handle ?? "";

  const isCurrentUser =
    (searchParams?.get("user") as string)?.toLowerCase() ===
    handleOrWallet.toLowerCase();

  const tabTarget = USER_PAGE_TAB_IDS.PROXY;
  return (
    <>
      <ProfileActivityLogItemAction action="created proxy action" />
      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {getProxyActionLabel(locale, log.contents.type)}
      </span>
      <ProfileActivityLogItemAction action="for" />
      <CommonProfileLink
        handleOrWallet={handleOrWallet}
        isCurrentUser={isCurrentUser}
        tabTarget={tabTarget}
        textClassName={`tw-text-sm lg:tw-text-base tw-font-semibold tw-text-iron-100 ${PROFILE_ACTIVITY_EMPHASIS}`}
      />
    </>
  );
}
