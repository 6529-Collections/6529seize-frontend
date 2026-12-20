"use client";

import "@/i18n/namespaces/distribution-plan-actions";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import DistributionPlanSecondaryText from "@/components/distribution-plan-tool/common/DistributionPlanSecondaryText";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { useContext, useId, useState } from "react";
import BuildPhaseFormConfigModalTitle from "./BuildPhaseFormConfigModalTitle";
import ComponentConfigMeta from "./ComponentConfigMeta";
import ComponentConfigNextBtn from "./ComponentConfigNextBtn";

export default function ComponentAddSpots({
  onSelectMaxMintCount,
  title,
  uniqueWalletsCount = null,
  isLoadingUniqueWalletsCount = false,
  onClose,
}: {
  readonly onSelectMaxMintCount: (maxMints: number) => void;
  readonly title: string;
  readonly uniqueWalletsCount?: number | null | undefined;
  readonly isLoadingUniqueWalletsCount?: boolean | undefined;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const countId = useId();
  const { setToasts } = useContext(DistributionPlanToolContext);

  const [maxMints, setMaxMints] = useState<number | string>("");

  const onAddSpots = () => {
    if (typeof maxMints !== "number") {
      setToasts({
        messages: [t(locale, "distributionPlanActions.enterMintLimit")],
        type: "error",
      });
      return;
    }

    if (typeof maxMints === "number" && maxMints < 1) {
      setToasts({
        messages: [t(locale, "distributionPlanActions.positiveMintLimit")],
        type: "error",
      });
      return;
    }
    onSelectMaxMintCount(maxMints);
  };

  const isDisabled = !maxMints || typeof maxMints !== "number" || maxMints < 1;

  return (
    <div className="tw-px-6 tw-pb-6 tw-pt-4">
      <BuildPhaseFormConfigModalTitle title={title} onClose={onClose} />
      <DistributionPlanSecondaryText>
        {t(locale, "emma.maxMintsPerAddressQuestion")}
      </DistributionPlanSecondaryText>
      <div className="tw-mt-6">
        <label
          htmlFor={countId}
          className="tw-block tw-text-sm tw-font-medium tw-leading-6 tw-text-white"
        >
          {t(locale, "emma.phase.count")}
        </label>
        <div className="tw-mt-1.5">
          <div className="tw-flex tw-rounded-md tw-bg-white/5 tw-ring-1 tw-ring-inset tw-ring-iron-500 tw-transition tw-duration-300 tw-ease-out focus-within:tw-ring-1 focus-within:tw-ring-inset focus-within:tw-ring-primary-400 hover:tw-ring-iron-400">
            <input
              id={countId}
              type="number"
              value={maxMints}
              onChange={(event) =>
                event.target.value
                  ? setMaxMints(Number(event.target.value))
                  : setMaxMints("")
              }
              aria-invalid={typeof maxMints === "number" && maxMints < 1}
              className="tw-form-input tw-min-w-0 tw-flex-1 tw-border-0 tw-bg-transparent tw-px-3 tw-py-3 tw-text-white placeholder:tw-text-iron-400 focus:tw-ring-0 sm:tw-text-sm sm:tw-leading-6"
              placeholder={t(locale, "emma.phase.maxMintPlaceholder")}
            />
          </div>
        </div>
      </div>

      <ComponentConfigNextBtn
        showSkipBtn={false}
        showNextBtn={!isDisabled}
        onSkip={() => undefined}
        onNext={onAddSpots}
        isDisabled={isDisabled}
      >
        <ComponentConfigMeta
          tags={[]}
          walletsCount={uniqueWalletsCount}
          isLoading={isLoadingUniqueWalletsCount}
        />
      </ComponentConfigNextBtn>
    </div>
  );
}
