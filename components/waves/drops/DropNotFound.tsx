import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";

/**
 * Component to show when a drop is not found
 */
export default function DropNotFound() {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-items-center tw-gap-x-1.5">
      <div className="tw-h-6 tw-w-6 tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-800 tw-relative tw-flex-shrink-0 tw-rounded-md z-10">
        <div className="tw-h-full tw-w-full tw-bg-iron-800 tw-rounded-md" />
      </div>
      <p className="tw-mb-0 tw-text-sm tw-text-iron-200 tw-font-semibold">
        {t(locale, "waves.dropControls.waveActivity.dropNotFoundMessage")}
      </p>
    </div>
  );
}
