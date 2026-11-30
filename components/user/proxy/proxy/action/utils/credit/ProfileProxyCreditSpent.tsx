import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { formatNumberWithCommas } from "@/helpers/Helpers";

export default function ProfileProxyCreditSpent({
  profileProxyAction,
}: {
  readonly profileProxyAction: ApiProfileProxyAction;
}) {
  return (
    <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-[13px] tw-leading-[18px]">
      <span className="tw-text-iron-500">Spent:</span>
      <span className="tw-break-all tw-font-medium tw-tabular-nums tw-text-iron-200">
        {formatNumberWithCommas(profileProxyAction.credit_spent ?? 0)}
      </span>
    </div>
  );
}
