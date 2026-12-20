"use client";

import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { useAuth } from "@/components/auth/Auth";
import IconButton from "@/components/utils/button/IconButton";
import PencilIcon, {
  PencilIconSize,
} from "@/components/utils/icons/PencilIcon";
import { formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

export default function ProfileProxyCredit({
  profileProxy,
  profileProxyAction,
  onCreditEdit,
}: {
  readonly profileProxy: ApiProfileProxy;
  readonly profileProxyAction: ApiProfileProxyAction;
  readonly onCreditEdit: () => void;
}) {
  const { connectedProfile } = useAuth();
  const locale = useBrowserLocale();
  const isOwner = connectedProfile?.id === profileProxy.created_by.id;

  return (
    <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-[13px] tw-leading-[18px]">
      <span className="tw-text-iron-500">{t(locale, "user.proxy.credit")}</span>
      <span className="tw-break-all tw-font-medium tw-tabular-nums tw-text-iron-200">
        {formatNumber(locale, profileProxyAction.credit_amount ?? 0, {
          maximumFractionDigits: 20,
        })}
      </span>
      {isOwner && (
        <IconButton
          type="button"
          aria-label={t(locale, "user.proxy.editCredit")}
          size={28}
          variant="ghost"
          shape="circle"
          className="-tw-my-1.5"
          onClick={onCreditEdit}
        >
          <PencilIcon size={PencilIconSize.SMALL} />
        </IconButton>
      )}
    </div>
  );
}
