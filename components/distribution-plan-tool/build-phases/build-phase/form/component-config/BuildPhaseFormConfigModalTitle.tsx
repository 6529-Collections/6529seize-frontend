import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
export default function BuildPhaseFormConfigModalTitle({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  const locale = useBrowserLocale();
  return (
    <>
      <div className="tw-inline-flex tw-w-full tw-items-center tw-justify-between">
        <p className="tw-m-0 tw-max-w-sm tw-text-lg tw-font-medium tw-text-white">
          {title}
        </p>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          type="button"
          className="tw-flex tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-900 tw-p-2.5 tw-text-iron-400 tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          <span className="tw-sr-only">{t(locale, "common.close")}</span>
          <svg
            aria-hidden="true"
            className="tw-h-6 tw-w-6"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="1.5"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>
    </>
  );
}
