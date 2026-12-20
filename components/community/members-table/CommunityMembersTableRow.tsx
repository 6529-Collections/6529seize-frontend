import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import UserCICTypeIcon from "@/components/user/utils/user-cic-type/UserCICTypeIcon";
import { formatActivityTime } from "@/components/latest-activity/formatActivityTime";
import { formatInteger, formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import type { ApiCommunityMemberOverview } from "@/generated/models/ApiCommunityMemberOverview";
import { isEthereumAddress } from "@/helpers/AllowlistToolHelpers";
import { formatLargeNumber } from "@/helpers/Helpers";
import { ImageScale, getScaledImageUri } from "@/helpers/image.helpers";
import { DATA_TABLE_INTERACTIVE_ROW_CLASS_NAME } from "@/components/utils/table/tableStyles";
import Link from "next/link";
import { useId } from "react";
import { Tooltip } from "react-tooltip";

const TABLE_CELL_CLASS_NAME =
  "tw-whitespace-nowrap tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-2 tw-py-2 tw-text-xs tw-font-medium tw-leading-5 md:tw-px-4 md:tw-py-3 md:tw-text-sm";

export default function CommunityMembersTableRow({
  member,
  rank,
}: {
  readonly member: ApiCommunityMemberOverview;
  readonly rank: number;
}) {
  const locale = useBrowserLocale();
  const formattedTdh =
    locale === "en-US" || locale === "en-GB"
      ? formatLargeNumber(member.tdh)
      : formatNumber(locale, member.tdh, {
          notation: "compact",
          maximumFractionDigits: 1,
        });
  const metric = (value: number) =>
    value === 0
      ? "-"
      : formatNumber(locale, value, { maximumFractionDigits: 20 });
  const isNotProfile = isEthereumAddress(member.detail_view_key);
  const isProfile = !isNotProfile;

  const textColorClass = isProfile ? "tw-text-iron-50" : "tw-text-iron-400";
  const path = `/${member.detail_view_key}`;
  const tdhId = useId();
  const tooltipId = `tdh-tooltip-${member.detail_view_key}`;
  const tdhRate = t(locale, "networkBrowse.members.tdhRate", {
    rate: `${member.tdh_rate > 0 ? "+" : ""}${metric(Math.round(member.tdh_rate))}`,
  });
  return (
    <tr className={`tw-group ${DATA_TABLE_INTERACTIVE_ROW_CLASS_NAME}`}>
      <td
        className={`${TABLE_CELL_CLASS_NAME} tw-text-center tw-font-semibold tw-text-iron-100`}
      >
        {formatInteger(locale, rank)}
      </td>
      <td className={`${TABLE_CELL_CLASS_NAME} tw-text-left ${textColorClass}`}>
        <div className="tw-flex tw-items-center tw-gap-2 md:tw-gap-3">
          <div className="tw-flex tw-h-8 tw-w-8 tw-shrink-0 tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-800 md:tw-h-10 md:tw-w-10">
            <div className="tw-h-full tw-w-full tw-max-w-full">
              <div className="tw-flex tw-h-full tw-items-center tw-justify-center tw-text-center">
                {member.pfp && (
                  <img
                    src={getScaledImageUri(member.pfp, ImageScale.W_AUTO_H_50)}
                    alt=""
                    className="tw-h-full tw-w-full tw-bg-transparent tw-object-contain"
                  />
                )}
              </div>
            </div>
          </div>
          <div
            className={`tw-max-w-[6rem] tw-truncate md:tw-max-w-[15rem] ${textColorClass}`}
          >
            <Link
              href={path}
              aria-describedby={tdhId}
              data-tooltip-id={tooltipId}
              className={`tw-text-[13px] tw-font-medium tw-leading-5 tw-no-underline tw-transition tw-duration-300 tw-ease-out group-focus-within:tw-text-iron-400 group-focus-within:tw-no-underline group-hover:tw-text-iron-400 group-hover:tw-no-underline md:tw-text-sm ${textColorClass}`}
            >
              {member.display}
            </Link>
          </div>
        </div>
      </td>
      <td
        className={`${TABLE_CELL_CLASS_NAME} tw-text-center ${
          isNotProfile ? "tw-opacity-50" : ""
        }`}
      >
        <UserCICAndLevel
          level={member.level}
          size={UserCICAndLevelSize.MEDIUM}
        />
      </td>
      <td
        className={`${TABLE_CELL_CLASS_NAME} tw-text-right tw-tabular-nums ${textColorClass}`}
      >
        <span data-tooltip-id={tooltipId} className="tw-cursor-default">
          {member.tdh === 0 ? "-" : formattedTdh}
        </span>
        <span id={tdhId} hidden>
          TDH: {metric(member.tdh)}. {tdhRate}
        </span>
        <Tooltip
          id={tooltipId}
          place="top"
          style={{
            backgroundColor: "#1F2937",
            color: "white",
            padding: "8px 12px",
          }}
        >
          <div className="tw-flex tw-flex-col tw-gap-y-1">
            <span>TDH: {metric(member.tdh)}</span>
            <span>{tdhRate}</span>
          </div>
        </Tooltip>
      </td>
      <td
        className={`${TABLE_CELL_CLASS_NAME} tw-text-right tw-tabular-nums ${textColorClass}`}
      >
        {metric(member.rep)}
      </td>
      <td
        className={`${TABLE_CELL_CLASS_NAME} tw-text-right tw-tabular-nums ${textColorClass}`}
      >
        <div className="tw-flex tw-items-center tw-justify-end tw-gap-x-2">
          {metric(member.cic)}
          <div className="tw-h-5 tw-w-5">
            <UserCICTypeIcon cic={member.cic} />
          </div>
        </div>
      </td>
      <td className={`${TABLE_CELL_CLASS_NAME} tw-text-left ${textColorClass}`}>
        {member.last_activity && (
          <span>
            {formatActivityTime(locale, member.last_activity, "member")}
          </span>
        )}
      </td>
    </tr>
  );
}
