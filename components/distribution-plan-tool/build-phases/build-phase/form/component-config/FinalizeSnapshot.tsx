"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import type { BuildPhasesPhase } from "@/components/distribution-plan-tool/build-phases/BuildPhases";
import DistributionPlanSecondaryText from "@/components/distribution-plan-tool/common/DistributionPlanSecondaryText";
import { useEffect } from "react";
import type {
  DistributionPlanSnapshot,
  PhaseGroupSnapshotConfig,
} from "../BuildPhaseFormConfigModal";
import BuildPhaseFormConfigModalTitle from "./BuildPhaseFormConfigModalTitle";
import ComponentConfigMeta from "./ComponentConfigMeta";
import FinalizeSnapshotsTable from "./snapshots-table/FinalizeSnapshotsTable";

interface FinalizeSnapshotProps {
  readonly onConfigureGroup: () => void;
  readonly onAddAnotherSnapshot: () => void;
  readonly onRemoveGroupSnapshot: (groupSnapshotId: string) => void;
  readonly onStartAgain: () => void;
  readonly groupSnapshots: PhaseGroupSnapshotConfig[];
  readonly snapshots: DistributionPlanSnapshot[];
  readonly title: string;
  readonly uniqueWalletsCount?: number | null | undefined;
  readonly isLoadingUniqueWalletsCount?: boolean | undefined;
  readonly onClose: () => void;
  readonly phases: BuildPhasesPhase[];
}

export default function FinalizeSnapshot({
  onConfigureGroup,
  onAddAnotherSnapshot,
  onRemoveGroupSnapshot,
  onStartAgain,
  groupSnapshots,
  snapshots,
  title,
  uniqueWalletsCount = null,
  isLoadingUniqueWalletsCount = false,
  onClose,
  phases,
}: FinalizeSnapshotProps) {
  const locale = useBrowserLocale();
  useEffect(() => {
    if (!groupSnapshots.length) {
      onStartAgain();
    }
  }, [groupSnapshots, onStartAgain]);

  return (
    <div className="tw-px-6 tw-pb-6 tw-pt-4">
      <BuildPhaseFormConfigModalTitle title={title} onClose={onClose} />
      <DistributionPlanSecondaryText>
        Here you can see your snapshot configurations.
        <br />
        If you would like to add another snapshot, click &ldquo;Add another
        snapshot&rdquo;, otherwise click &ldquo;Configure Group&rdquo;.
      </DistributionPlanSecondaryText>
      {!!groupSnapshots.length && (
        <div className="tw-mt-6">
          <FinalizeSnapshotsTable
            onRemoveGroupSnapshot={onRemoveGroupSnapshot}
            groupSnapshots={groupSnapshots}
            snapshots={snapshots}
            phases={phases}
          />
        </div>
      )}
      <div className="tw-mt-8 tw-flex tw-w-full tw-items-center tw-justify-between">
        <ComponentConfigMeta
          tags={[]}
          walletsCount={uniqueWalletsCount}
          isLoading={isLoadingUniqueWalletsCount}
        />
        <div className="tw-flex tw-justify-end tw-gap-x-4">
          <button
            onClick={onAddAnotherSnapshot}
            type="button"
            className="tw-inline-flex tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border-2 tw-border-solid tw-border-iron-700 tw-bg-transparent tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800/80"
          >
            {t(locale, "emma.plan.addAnotherSnapshot")}
          </button>
          <button
            onClick={onConfigureGroup}
            type="button"
            className="tw-relative tw-inline-flex tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-primary-500 tw-bg-primary-500 tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-transition tw-duration-300 tw-ease-out hover:tw-border-primary-600 hover:tw-bg-primary-600"
          >
            {t(locale, "emma.plan.configureGroup")}
          </button>
        </div>
      </div>
    </div>
  );
}
