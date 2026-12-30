"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import { tRich } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import Countdown from "@/components/distribution-plan-tool/common/Countdown";
import { BlockPickerAdvancedItemBlockLink } from "../advanced/BlockPickerAdvancedItemBlock";

export default function BlockPickerResultHeader({
  timestamp,
  blocknumber,
}: {
  timestamp: number;
  blocknumber: number;
}) {
  const locale = useBrowserLocale();
  const date = formatDate(locale, timestamp, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  return (
    <div className="tw-mt-8 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6">
      <div className="sm:tw-flex sm:tw-items-baseline sm:tw-justify-between">
        <div className="tw-inline-flex tw-items-center tw-space-x-2">
          <div className="tw-text-iron-300">
            {tRich<React.ReactNode>(
              locale,
              "networkBrowse.tools.closestBlock",
              {
                block: (
                  <span
                    key="block"
                    className="tw-text-lg tw-font-semibold tw-text-iron-50"
                  >
                    <BlockPickerAdvancedItemBlockLink
                      block={blocknumber}
                      blockParts={[blocknumber.toString()]}
                    />
                  </span>
                ),
                date,
              }
            )}
          </div>
        </div>
      </div>
      <div className="tw-mt-1 tw-text-sm tw-font-semibold tw-text-iron-100">
        <Countdown timestamp={timestamp} />
      </div>
    </div>
  );
}
