import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { Tooltip } from "react-tooltip";
import { useId } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-creation";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import type { CreateWaveOutcomeConfig } from "@/types/waves.types";
import {
  CREATE_WAVE_OUTCOME_ROW_ACTION_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_DETAIL_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_GRID_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_SURFACE_CLASSES,
  CREATE_WAVE_OUTCOME_ROW_TYPE_CLASSES,
} from "../createWaveOutcomeRowStyles";

export default function CreateWaveOutcomesRowManual({
  waveType,
  outcome,
  removeOutcome,
}: {
  readonly waveType: ApiWaveType;
  readonly outcome: CreateWaveOutcomeConfig;
  readonly removeOutcome: () => void;
}) {
  const tooltipId = useId();
  const locale = useBrowserLocale();

  if (waveType === ApiWaveType.Chat) {
    return <div />;
  }

  const title = outcome.title?.trim();
  const removeLabel = title
    ? t(locale, "waves.create.outcomes.removeNamed", { title })
    : t(locale, "waves.create.outcomes.remove");

  return (
    <>
      <div className={CREATE_WAVE_OUTCOME_ROW_SURFACE_CLASSES}>
        <div className={CREATE_WAVE_OUTCOME_ROW_GRID_CLASSES}>
          <h3 className={CREATE_WAVE_OUTCOME_ROW_TYPE_CLASSES}>
            {t(locale, "waves.create.review.manual")}
          </h3>
          <p
            className={`${CREATE_WAVE_OUTCOME_ROW_DETAIL_CLASSES} tw-truncate`}
            data-tooltip-id={tooltipId}
          >
            {outcome.title}
          </p>
          <button
            type="button"
            onClick={removeOutcome}
            aria-label={removeLabel}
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
      <Tooltip id={tooltipId} style={TOOLTIP_STYLES}>
        {outcome.title}
      </Tooltip>
    </>
  );
}
