import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
export const SystemAdjustmentPill: React.FC = () => {
  const locale = useBrowserLocale();
  return (
    <span className="tw-inline-flex tw-items-center tw-gap-x-1.5 tw-whitespace-nowrap tw-rounded-md tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-iron-700">
      <svg
        className="tw-h-1.5 tw-w-1.5 tw-flex-shrink-0 tw-fill-red"
        viewBox="0 0 6 6"
        aria-hidden="true"
      >
        <circle cx="3" cy="3" r="3" />
      </svg>
      <span>{t(locale, "interface.headingSystemAdjustment")}</span>
    </span>
  );
};
