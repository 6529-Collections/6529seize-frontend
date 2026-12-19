import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-creation-settings";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { ApiWaveType } from "@/generated/models/ApiWaveType";
import {
  getCreateWaveStepLabel,
  getCreateWaveMainSteps,
} from "@/helpers/waves/waves.constants";
import type { CreateWaveStep } from "@/types/waves.types";
import CreateWavesMainStep from "./CreateWavesMainStep";

export default function CreateWavesMainSteps({
  waveType,
  ongoingRanking = false,
  activeStep,
  disabled = false,
  onStep,
}: {
  readonly waveType: ApiWaveType;
  readonly ongoingRanking?: boolean;
  readonly activeStep: CreateWaveStep;
  readonly disabled?: boolean;
  readonly onStep: (step: CreateWaveStep) => void;
}) {
  const locale = useBrowserLocale();
  const steps = getCreateWaveMainSteps({ waveType, ongoingRanking });
  const activeStepIndex = steps.indexOf(activeStep);
  return (
    <div className="tw-hidden tw-min-h-full tw-w-full lg:tw-block">
      <nav
        aria-label={t(locale, "waves.creationSettings.creation.progressLabel")}
        className="tw-h-full"
      >
        <div className="tw-flex tw-h-full tw-flex-col tw-items-end">
          {steps.map((step, stepIndex) => (
            <CreateWavesMainStep
              key={step}
              isLast={stepIndex === steps.length - 1}
              label={getCreateWaveStepLabel({ step, waveType, locale })}
              stepIndex={stepIndex}
              activeStepIndex={activeStepIndex}
              step={step}
              disabled={disabled}
              onStep={onStep}
            />
          ))}
        </div>
      </nav>
    </div>
  );
}
