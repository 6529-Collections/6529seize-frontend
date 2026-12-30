import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import type { PredictBlockNumbersResponseApiModel } from "@/app/tools/block-finder/page.client";
import BlockPickerAdvancedItemBlock from "../advanced/BlockPickerAdvancedItemBlock";

export default function BlockPickerResultTableRowModal({
  predictedBlock,
}: {
  predictedBlock: PredictBlockNumbersResponseApiModel;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-overflow-hidden tw-rounded-lg">
      <div className="tw-max-h-[calc(100dvh-6rem)] tw-overflow-y-auto tw-p-6">
        <div className="tw-pr-11">
          <p className="tw-mb-0 tw-text-lg tw-font-semibold tw-text-iron-100">
            {t(
              locale,
              predictedBlock.count === 1
                ? "tools.blockFinder.matchOne"
                : "tools.blockFinder.matchMany",
              { digits: String(predictedBlock.blockNumberIncludes) }
            )}
          </p>
          <p className="tw-mb-0 tw-text-sm tw-font-normal tw-text-iron-400">
            {t(locale, "tools.blockFinder.matchTotal", {
              count: formatInteger(locale, predictedBlock.count),
            })}
          </p>
        </div>
        <div className="tw-mt-4 tw-space-y-0.5">
          {predictedBlock.blockNumbers.map((block: number) => (
            <div key={block} className="tw-text-base tw-font-normal">
              <BlockPickerAdvancedItemBlock
                key={block}
                block={block}
                blockParts={predictedBlock.blockNumberIncludes}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
