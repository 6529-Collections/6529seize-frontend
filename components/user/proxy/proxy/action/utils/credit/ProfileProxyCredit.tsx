"use client";

import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { useAuth } from "@/components/auth/Auth";
import IconButton from "@/components/utils/button/IconButton";
import PencilIcon, {
  PencilIconSize,
} from "@/components/utils/icons/PencilIcon";
import { formatNumberWithCommas } from "@/helpers/Helpers";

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
  const isOwner = connectedProfile?.id === profileProxy.created_by.id;

  return (
    <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-[13px] tw-leading-[18px]">
      <span className="tw-text-iron-500">Credit:</span>
      <span className="tw-break-all tw-font-medium tw-tabular-nums tw-text-iron-200">
        {formatNumberWithCommas(profileProxyAction.credit_amount ?? 0)}
      </span>
      {isOwner && (
        <IconButton
          type="button"
          aria-label="Edit credit"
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
