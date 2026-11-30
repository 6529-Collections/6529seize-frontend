import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { ProfileProxyActionStatus, ProfileProxySide } from "@/entities/IProxy";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { useId } from "react";

const STATUS_CLASSES: Record<ProfileProxyActionStatus, string> = {
  [ProfileProxyActionStatus.ACTIVE]: "tw-text-green",
  [ProfileProxyActionStatus.REJECTED]: "tw-text-red",
  [ProfileProxyActionStatus.REVOKED]: "tw-text-red",
  [ProfileProxyActionStatus.PENDING]: "tw-text-[#FEC84B]",
};

const STATUS_LABELS: Record<
  ProfileProxySide,
  Record<ProfileProxyActionStatus, MessageKey>
> = {
  [ProfileProxySide.GRANTED]: {
    [ProfileProxyActionStatus.ACTIVE]: "user.proxy.status.granted",
    [ProfileProxyActionStatus.REJECTED]: "user.proxy.status.rejected",
    [ProfileProxyActionStatus.REVOKED]: "user.proxy.status.revoked",
    [ProfileProxyActionStatus.PENDING]: "user.proxy.status.pending",
  },
  [ProfileProxySide.RECEIVED]: {
    [ProfileProxyActionStatus.ACTIVE]: "user.proxy.status.accepted",
    [ProfileProxyActionStatus.REJECTED]: "user.proxy.status.rejected",
    [ProfileProxyActionStatus.REVOKED]: "user.proxy.status.revoked",
    [ProfileProxyActionStatus.PENDING]: "user.proxy.status.pending",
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
  const locale = useBrowserLocale();
  const owner = statusOwnerProfile.handle ?? statusOwnerProfile.primary_address;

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
            alt={owner}
            className="tw-size-4 tw-flex-none tw-rounded tw-bg-iron-800"
          />
        ) : (
          <span
            role="img"
            aria-label={owner}
            className="tw-size-4 tw-flex-none tw-rounded tw-bg-iron-800"
          />
        )}
        <span
          className={`${STATUS_CLASSES[status]} tw-flex-none tw-pl-1.5 tw-text-[13px] tw-font-medium tw-leading-[18px]`}
        >
          {t(locale, STATUS_LABELS[side][status])}
        </span>
      </span>
      <BodyPortalTooltip id={tooltipId} opacity={1} style={TOOLTIP_STYLES}>
        {statusOwnerProfile.handle}
      </BodyPortalTooltip>
    </>
  );
}
