"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-creation-settings";

export default function CreateWaveDropsMetadataAddRowButton({
  itemsCount,
  onAddNewRow,
}: {
  readonly itemsCount: number;
  readonly onAddNewRow: () => void;
}) {
  const locale = useBrowserLocale();
  const label = t(
    locale,
    itemsCount ? "waveCreationSettings.metadata.addMore" : "common.add"
  );
  return (
    <div className="tw-flex tw-justify-center">
      <button
        onClick={onAddNewRow}
        type="button"
        lang={locale}
        className="tw-flex tw-min-h-11 tw-max-w-full tw-items-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2 tw-py-1 tw-text-sm tw-font-semibold tw-text-primary-300 tw-transition tw-duration-300 tw-ease-out hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none"
      >
        <svg
          className="tw-mr-2 tw-h-5 tw-w-5 tw-flex-shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 5V19M5 12H19"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-whitespace-normal">
          {label}
        </span>
      </button>
    </div>
  );
}
