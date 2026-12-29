import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-creation";
import { t } from "@/i18n/messages";
import { Tooltip } from "react-tooltip";
import { useId } from "react";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { formatNumber } from "@/i18n/format";
import type { CreateWaveOutcomeConfig } from "@/types/waves.types";
import {
  CREATE_WAVE_OUTCOME_ROW_ACTION_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_DETAIL_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_GRID_WITH_VALUE_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_SURFACE_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_TYPE_CLASSES,
} from "../createWaveOutcomeRowStyles";

export default function CreateWaveOutcomesRowRepApprove({
  outcome,
  removeOutcome,
}: {
  readonly outcome: CreateWaveOutcomeConfig;
  readonly removeOutcome: () => void;
}) {
  const locale = useBrowserLocale();
  const tooltipId = useId();

  return (
    <>
      <div className={CREATE_WAVE_OUTCOME_ROW_SURFACE_CLASSES}>
        <div className={CREATE_WAVE_OUTCOME_ROW_GRID_WITH_VALUE_CLASSES}>
          <h3 className={CREATE_WAVE_OUTCOME_ROW_TYPE_CLASSES}>Rep</h3>
          <div className="tw-flex tw-min-h-8 tw-min-w-0 tw-items-center">
            <p
              className={`${CREATE_WAVE_OUTCOME_ROW_DETAIL_CLASSES} tw-truncate`}
              data-tooltip-id={tooltipId}
            >
              {outcome.category}
            </p>
          </div>
          <div className="tw-flex tw-min-h-8 tw-shrink-0 tw-items-center">
            <p
              className={`${CREATE_WAVE_OUTCOME_ROW_DETAIL_CLASSES} tw-text-nowrap`}
            >
              {formatNumber(locale, outcome.credit ?? 0, {
                notation: "compact",
                maximumFractionDigits: 1,
              })}{" "}
              Rep
            </p>
          </div>
          <div className="tw-flex tw-min-h-8 tw-items-center tw-justify-end">
            <button
              type="button"
              onClick={removeOutcome}
              aria-label={t(locale, "waves.create.outcomes.remove")}
              className={CREATE_WAVE_OUTCOME_ROW_ACTION_CLASSES}
            >
              <svg
                className="tw-h-5 tw-w-5 tw-flex-shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M9 3H15M3 6H21M19 6L18.2987 16.5193C18.1935 18.0975 18.1409 18.8867 17.8 19.485C17.4999 20.0118 17.0472 20.4353 16.5017 20.6997C15.882 21 15.0911 21 13.5093 21H10.4907C8.90891 21 8.11803 21 7.49834 20.6997C6.95276 20.4353 6.50009 20.0118 6.19998 19.485C5.85911 18.8867 5.8065 18.0975 5.70129 16.5193L5 6M10 10.5V15.5M14 10.5V15.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
      <Tooltip id={tooltipId} style={TOOLTIP_STYLES}>
        {outcome.category}
      </Tooltip>
    </>
  );
}
