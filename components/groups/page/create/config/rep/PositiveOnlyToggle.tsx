import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/group-criteria";

interface PositiveOnlyToggleProps {
  readonly positiveOnly: boolean;
  readonly setPositiveOnly: (newValue: boolean) => void;
}

export default function PositiveOnlyToggle({
  positiveOnly,
  setPositiveOnly,
}: PositiveOnlyToggleProps) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-hidden">
      <label
        htmlFor="positive-only-toggle"
        className="tw-flex tw-cursor-pointer"
      >
        <div className="tw-flex tw-items-center tw-gap-x-2 sm:tw-gap-x-3">
          <div
            className={`tw-rounded-full tw-bg-gradient-to-b tw-p-[1px] ${
              positiveOnly ? "tw-from-primary-300" : "tw-from-iron-600"
            }`}
          >
            <input
              id="positive-only-toggle"
              type="checkbox"
              checked={positiveOnly}
              onChange={() => setPositiveOnly(!positiveOnly)}
              className="tw-peer tw-sr-only"
            />
            <span
              className={`tw-p-0 tw-relative tw-flex tw-items-center tw-h-6 tw-w-11 tw-flex-shrink-0 tw-cursor-pointer tw-rounded-full tw-border-2 tw-border-transparent tw-transition-colors tw-duration-200 tw-ease-in-out peer-focus-visible:tw-ring-2 peer-focus-visible:tw-ring-primary-400 peer-focus-visible:tw-ring-offset-2 peer-focus-visible:tw-ring-offset-iron-950 ${
                positiveOnly ? "tw-bg-primary-500" : "tw-bg-iron-700"
              }`}
              role="switch"
              aria-checked={positiveOnly}
            >
              <span
                aria-hidden="true"
                className={`tw-pointer-events-none tw-inline-block tw-h-5 tw-w-5 tw-transform tw-rounded-full tw-bg-iron-50 tw-shadow tw-ring-0 tw-transition tw-duration-200 tw-ease-in-out ${
                  positiveOnly ? "tw-translate-x-5" : "tw-translate-x-0"
                }`}
              ></span>
            </span>
          </div>
          <span className="tw-mb-0 tw-text-sm sm:tw-text-base tw-font-semibold tw-text-iron-50">
            {t(locale, "groupCriteria.positiveRating.only")}
          </span>
        </div>
      </label>
    </div>
  );
}
