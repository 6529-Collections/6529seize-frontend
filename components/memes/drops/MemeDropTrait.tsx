import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { formatNumber } from "@/i18n/format";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import React from "react";
import { Tooltip } from "react-tooltip";

interface MemeDropTraitProps {
  readonly label: string;
  readonly value: string;
  readonly dropId?: string | undefined;
}

const convertValue = (locale: SupportedLocale, value: string) => {
  if (value === "true") {
    return t(locale, "common.yes");
  }
  if (value === "false") {
    return t(locale, "common.no");
  }

  if (!isNaN(Number(value))) {
    return formatNumber(locale, Number(value), { maximumFractionDigits: 20 });
  }

  return value;
};

const MemeDropTrait: React.FC<MemeDropTraitProps> = ({
  label,
  value,
  dropId,
}) => {
  const locale = useBrowserLocale();
  const isMobile = useIsMobileDevice();
  const convertedValue = convertValue(locale, value);
  const tooltipId = dropId
    ? `meme-drop-trait-${dropId}-${label}`
    : `meme-drop-trait-${label}`;

  return (
    <div className="tw-flex tw-flex-col tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-px-3 tw-py-1.5">
      <span className="tw-mb-1 tw-block tw-text-label tw-font-medium tw-uppercase tw-text-iron-400">
        {label}
      </span>
      <>
        <span
          className="tw-truncate tw-text-meta tw-font-semibold tw-text-iron-200"
          data-tooltip-id={tooltipId}
        >
          {convertedValue}
        </span>
        {!isMobile && (
          <Tooltip
            id={tooltipId}
            place="top"
            offset={8}
            opacity={1}
            style={{
              padding: "4px 8px",
              background: "#37373E",
              color: "white",
              fontSize: "13px",
              fontWeight: 500,
              borderRadius: "6px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              zIndex: 99999,
              pointerEvents: "none",
            }}
          >
            <span className="tw-text-xs">{convertedValue}</span>
          </Tooltip>
        )}
      </>
    </div>
  );
};

export default MemeDropTrait;
