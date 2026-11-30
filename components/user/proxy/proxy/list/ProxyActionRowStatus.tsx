import { ProfileProxyActionStatus, ProfileProxySide } from "@/entities/IProxy";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { Tooltip } from "react-tooltip";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";

const STATUS_CLASSES: Record<ProfileProxyActionStatus, string> = {
  [ProfileProxyActionStatus.ACTIVE]: "tw-text-iron-300",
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
  return (
    <>
      <div
        className="tw-inline-flex tw-items-center"
        data-tooltip-id={`proxy-status-${statusOwnerProfile.id}`}
      >
        {statusOwnerProfile.pfp ? (
          <img
            src={getScaledImageUri(
              statusOwnerProfile.pfp,
              ImageScale.W_AUTO_H_50
            )}
            alt="Profile picture"
            className="tw-size-4 tw-flex-none tw-rounded tw-bg-iron-800 tw-ring-0"
          />
        ) : (
          <div className="tw-size-4 tw-flex-none tw-rounded tw-bg-iron-800 tw-ring-0"></div>
        )}
        <div
          className={`${STATUS_CLASSES[status]} tw-flex-none tw-pl-1.5 tw-text-[13px] tw-font-medium tw-leading-5`}
        >
          {STATUS_LABELS[side][status]}
        </div>
      </div>
      <Tooltip
        id={`proxy-status-${statusOwnerProfile.id}`}
        style={{
          backgroundColor: "#1F2937",
          color: "white",
          padding: "4px 8px",
        }}
      >
        {statusOwnerProfile.handle}
      </Tooltip>
    </>
  );
}
