"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import DistributionPlanSecondaryText from "@/components/distribution-plan-tool/common/DistributionPlanSecondaryText";
import "@/i18n/namespaces/emma";
import { useId, useState } from "react";
import { PhaseConfigStep } from "../BuildPhaseFormConfigModal";
import BuildPhaseFormConfigModalTitle from "./BuildPhaseFormConfigModalTitle";
import ComponentConfigMeta from "./ComponentConfigMeta";
import ComponentConfigNextBtn from "./ComponentConfigNextBtn";

export default function SnapshotSelectTokenIds({
  title,
  onNextStep,
  onSelectTokenIds,
  onClose,
}: {
  title: string;
  onNextStep: (step: PhaseConfigStep) => void;
  onSelectTokenIds: (tokenIds: string) => void;
  onClose: () => void;
}) {
  const tokenIdsId = useId();
  const locale = useBrowserLocale();
  const tokenIdsHintId = useId();
  const [formValues, setFormValues] = useState<{ tokenIds: string }>({
    tokenIds: "",
  });

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
  };
  const onNext = () => {
    onSelectTokenIds(formValues.tokenIds);
  };
  return (
    <div className="tw-relative tw-px-6 tw-pb-6 tw-pt-4">
      <BuildPhaseFormConfigModalTitle title={title} onClose={onClose} />
      <DistributionPlanSecondaryText>
        {tRich(locale, "emma.plan.tokenRequirement", {
          all: <strong key="all">{t(locale, "emma.plan.filterAll")}</strong>,
        })}
      </DistributionPlanSecondaryText>

      <div className="tw-mt-6">
        <div className="tw-mt-4 tw-flex-1">
          <label
            htmlFor={tokenIdsId}
            className="tw-text-sm tw-font-medium tw-text-iron-100"
          >
            {t(locale, "emma.snapshots.tokenIds")}
          </label>
          <p
            id={tokenIdsHintId}
            className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-iron-400"
          >
            {t(locale, "emma.snapshots.tokenIdsExample")}
          </p>
          <div className="tw-mt-2">
            <input
              type="text"
              name="tokenIds"
              value={formValues.tokenIds}
              onChange={handleChange}
              autoComplete="off"
              id={tokenIdsId}
              aria-describedby={tokenIdsHintId}
              placeholder={t(locale, "emma.snapshots.tokenIdsExample")}
              className="tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-700/40 tw-px-3 tw-py-3 tw-text-base tw-font-light tw-text-white tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-500 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-400 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 sm:tw-leading-6"
            />
          </div>
        </div>
      </div>
      <ComponentConfigNextBtn
        showSkipBtn={true}
        showNextBtn={!!formValues.tokenIds.length}
        isDisabled={!formValues.tokenIds.length}
        onSkip={() => onNextStep(PhaseConfigStep.SNAPSHOT_SELECT_TOP_HOLDERS)}
        onNext={onNext}
      >
        <ComponentConfigMeta tags={[]} walletsCount={null} isLoading={false} />
      </ComponentConfigNextBtn>
    </div>
  );
}
