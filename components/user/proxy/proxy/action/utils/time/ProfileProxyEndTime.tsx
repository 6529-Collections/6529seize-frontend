"use client";

import IconButton from "@/components/utils/button/IconButton";

import { useContext } from "react";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { AuthContext } from "@/components/auth/Auth";
import { getTimeUntil } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import PencilIcon, {
  PencilIconSize,
} from "@/components/utils/icons/PencilIcon";

export default function ProfileProxyEndTime({
  profileProxy,
  profileProxyAction,
  onEndTimeEdit,
}: {
  readonly profileProxy: ApiProfileProxy;
  readonly profileProxyAction: ApiProfileProxyAction;
  readonly onEndTimeEdit: () => void;
}) {
  const { connectedProfile } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const isOwner =
    !!connectedProfile && connectedProfile.id === profileProxy.created_by.id;

  return (
    <div className="tw-flex tw-items-center tw-gap-1">
      <span className="tw-text-iron-300">
        {profileProxyAction.end_time
          ? getTimeUntil(profileProxyAction.end_time)
          : t(locale, "user.proxy.endTimeUnset")}
      </span>
      {isOwner && (
        <IconButton
          type="button"
          aria-label={t(locale, "user.proxy.editEndTime")}
          size={28}
          variant="ghost"
          shape="circle"
          className="-tw-my-1.5"
          onClick={onEndTimeEdit}
        >
          <PencilIcon size={PencilIconSize.SMALL} />
        </IconButton>
      )}
    </div>
  );
}
