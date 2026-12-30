import "@/i18n/namespaces/user-collected-stats";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { formatNumber } from "@/i18n/format";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { textDirection } from "@/i18n/direction";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { useId } from "react";
import { Tooltip } from "react-tooltip";
import { getWalletActivityMessage } from "../../wallet-activity.messages";

enum RoyaltiesType {
  NONE = "NONE",
  BELOW_THRESHOLD = "BELOW_THRESHOLD",
  ABOVE_THRESHOLD = "ABOVE_THRESHOLD",
}

const ROYALTIES_THRESHOLD = 0.069;

export default function UserPageStatsActivityWalletTableRowRoyalties({
  royalties,
  transactionValue,
  locale = DEFAULT_LOCALE,
}: {
  readonly royalties: number;
  readonly transactionValue: number;
  readonly locale?: SupportedLocale | undefined;
}) {
  const tooltipId = buildTooltipId(useId(), "royalties-information");
  const royaltiesInformationLabel = getWalletActivityMessage(
    "user.collected.stats.walletActivity.royaltiesInformationLabel",
    undefined,
    locale
  );

  const getRoyaltiesPercentage = () => {
    if (!royalties) {
      return 0;
    }

    if (!transactionValue) {
      return 0;
    }
    return Math.round((royalties / transactionValue) * 10000) / 10000;
  };

  const percentage = getRoyaltiesPercentage();

  const getRoyaltiesType = () => {
    if (!royalties) {
      return RoyaltiesType.NONE;
    }

    if (!transactionValue) {
      return RoyaltiesType.NONE;
    }

    if (percentage < ROYALTIES_THRESHOLD) {
      return RoyaltiesType.BELOW_THRESHOLD;
    }

    return RoyaltiesType.ABOVE_THRESHOLD;
  };

  const royaltiesType = getRoyaltiesType();

  const getContent = (): string =>
    getWalletActivityMessage(
      "user.collected.stats.walletActivity.royaltiesValue",
      {
        amount: formatNumber(locale, +royalties.toFixed(7), {
          maximumFractionDigits: 7,
        }),
        percentage: formatNumber(locale, +(percentage * 100).toFixed(3), {
          maximumFractionDigits: 3,
        }),
      },
      locale
    );

  switch (royaltiesType) {
    case RoyaltiesType.NONE:
      return null;
    case RoyaltiesType.BELOW_THRESHOLD:
      return (
        <>
          <button
            type="button"
            className="tw-flex tw-h-10 tw-w-10 tw-items-center tw-justify-center tw-rounded-full tw-border-none tw-bg-transparent tw-p-0 focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
            aria-label={royaltiesInformationLabel}
            aria-describedby={tooltipId}
            data-tooltip-id={tooltipId}
          >
            <img
              src="/pepe-smile.png"
              className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-object-contain"
              alt=""
            />
          </button>
          <Tooltip
            id={tooltipId}
            place={textDirection(locale) === "rtl" ? "right" : "left"}
            className="tw-text-start"
            globalCloseEvents={{ escape: true }}
            style={TOOLTIP_STYLES}
          >
            {getContent()}
          </Tooltip>
        </>
      );
    case RoyaltiesType.ABOVE_THRESHOLD:
      return (
        <>
          <button
            type="button"
            className="tw-flex tw-h-10 tw-w-10 tw-items-center tw-justify-center tw-rounded-full tw-border-none tw-bg-transparent tw-p-0 focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
            aria-label={royaltiesInformationLabel}
            aria-describedby={tooltipId}
            data-tooltip-id={tooltipId}
          >
            <img
              src="/pepe-xglasses.png"
              className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-object-contain"
              alt=""
            />
          </button>
          <Tooltip
            id={tooltipId}
            place={textDirection(locale) === "rtl" ? "right" : "left"}
            className="tw-text-start"
            globalCloseEvents={{ escape: true }}
            style={TOOLTIP_STYLES}
          >
            {getContent()}
          </Tooltip>
        </>
      );
    default:
      assertUnreachable(royaltiesType);
      return null;
  }
}
