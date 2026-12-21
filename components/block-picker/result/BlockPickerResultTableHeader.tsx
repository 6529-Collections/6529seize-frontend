import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/date-controls";

export default function BlockPickerResultTableHeader() {
  const locale = useBrowserLocale();
  return (
    <thead className="tw-bg-iron-900/70">
      <tr>
        <th
          scope="col"
          className="tw-w-px tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-center tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {t(locale, "dateControls.blockFinder.blockIncludesHeading")}
        </th>
        <th
          scope="col"
          className="tw-w-px tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-center tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {t(locale, "dateControls.blockFinder.countHeading")}
        </th>
        <th
          scope="col"
          className="tw-w-full tw-px-4 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {t(locale, "dateControls.blockFinder.blocksHeading")}
        </th>
        <th
          scope="col"
          className="tw-w-[28px] tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-center tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {/* Focus (icon) */}
        </th>
      </tr>
    </thead>
  );
}
