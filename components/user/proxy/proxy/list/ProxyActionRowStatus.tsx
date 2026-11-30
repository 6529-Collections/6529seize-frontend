import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { ProfileProxyActionStatus, ProfileProxySide } from "@/entities/IProxy";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { useId } from "react";

const STATUS_CLASSES: Record<ProfileProxyActionStatus, string> = {
  [ProfileProxyActionStatus.ACTIVE]: "tw-text-green",
  [ProfileProxyActionStatus.REJECTED]: "tw-text-red",
  [ProfileProxyActionStatus.REVOKED]: "tw-text-red",
  [ProfileProxyActionStatus.PENDING]: "tw-text-[#FEC84B]",
};

const STATUS_LABELS: Record<
  ProfileProxySide,
  Record<ProfileProxyActionStatus, string>
> = {
  [ProfileProxySide.GRANTED]: {
    [ProfileProxyActionStatus.ACTIVE]: "Granted",
    [ProfileProxyActionStatus.REJECTED]: "Rejected",
    [ProfileProxyActionStatus.REVOKED]: "Revoked",
    [ProfileProxyActionStatus.PENDING]: "Pending",
  },
  [ProfileProxySide.RECEIVED]: {
    [ProfileProxyActionStatus.ACTIVE]: "Accepted",
    [ProfileProxyActionStatus.REJECTED]: "Rejected",
    [ProfileProxyActionStatus.REVOKED]: "Revoked",
    [ProfileProxyActionStatus.PENDING]: "Pending",
  },
};

export default function ProxyActionRowStatus({
  status,
  statusOwnerProfile,
  side,
}: {
  readonly status: ProfileProxyActionStatus;
  readonly statusOwnerProfile: ApiProfileMin;
  readonly side: ProfileProxySide;
}) {
  const tooltipId = buildTooltipId("proxy-status", useId());

  return (
    <>
      <span
        className="tw-inline-flex tw-items-center"
        data-tooltip-id={tooltipId}
      >
        {statusOwnerProfile.pfp ? (
          <img
            src={getScaledImageUri(
              statusOwnerProfile.pfp,
              ImageScale.W_AUTO_H_50
            )}
            alt="Profile picture"
            className="tw-size-4 tw-flex-none tw-rounded tw-bg-iron-800"
          />
        ) : (
          <span className="tw-size-4 tw-flex-none tw-rounded tw-bg-iron-800" />
        )}
        <span
          className={`${STATUS_CLASSES[status]} tw-flex-none tw-pl-1.5 tw-text-[13px] tw-font-medium tw-leading-[18px]`}
        >
          {STATUS_LABELS[side][status]}
        </span>
      </span>
      <BodyPortalTooltip id={tooltipId} opacity={1} style={TOOLTIP_STYLES}>
        {statusOwnerProfile.handle}
      </BodyPortalTooltip>
    </>
  );
}
