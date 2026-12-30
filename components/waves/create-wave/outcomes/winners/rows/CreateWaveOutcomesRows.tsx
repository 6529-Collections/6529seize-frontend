import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { ApiWaveType } from "@/generated/models/ApiWaveType";
import type { CREATE_WAVE_VALIDATION_ERROR } from "@/helpers/waves/create-wave.validation";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import type { CreateWaveOutcomeConfig } from "@/types/waves.types";
import CreateWaveOutcomesRow from "./CreateWaveOutcomesRow";
import { DECISION_EDITOR_MOBILE_STYLES } from "../../../utils/createWaveFormStyles";

export default function CreateWaveOutcomesRows({
  waveType,
  outcomes,
  setOutcomes,
}: {
  readonly waveType: ApiWaveType;
  readonly errors: CREATE_WAVE_VALIDATION_ERROR[];
  readonly outcomes: CreateWaveOutcomeConfig[];
  readonly setOutcomes: (outcomes: CreateWaveOutcomeConfig[]) => void;
}) {
  const locale = useBrowserLocale();
  const removeOutcome = (index: number) => {
    setOutcomes(outcomes.filter((_, i) => i !== index));
  };

  return (
    <div className="tw-flex tw-flex-col tw-gap-x-4 tw-gap-y-4">
      {outcomes.length ? (
        outcomes.map((outcome, i) => (
          <CreateWaveOutcomesRow
            key={i}
            waveType={waveType}
            outcome={outcome}
            removeOutcome={() => removeOutcome(i)}
          />
        ))
      ) : (
        <div className="tw-rounded-lg tw-border tw-border-dashed tw-border-iron-800 tw-bg-iron-900/40 tw-px-4 tw-py-5">
          <p
            className={`tw-mb-0 tw-mt-0 tw-text-sm tw-font-semibold tw-text-iron-200 ${DECISION_EDITOR_MOBILE_STYLES.heading}`}
          >
            {t(locale, "waves.create.outcomes.empty.title")}
          </p>
          <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-iron-400">
            {t(locale, "waves.create.outcomes.empty.description")}
          </p>
        </div>
      )}
    </div>
  );
}
