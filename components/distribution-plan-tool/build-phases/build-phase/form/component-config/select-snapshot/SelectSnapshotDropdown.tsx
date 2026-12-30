"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import LabeledListboxButton from "@/components/utils/select/dropdown/LabeledListboxButton";
import type { DistributionPlanSnapshot } from "@/components/distribution-plan-tool/build-phases/build-phase/form/BuildPhaseFormConfigModal";
import { Listbox } from "@headlessui/react";
import SelectSnapshotDropdownList from "./SelectSnapshotDropdownList";

export default function SelectSnapshotDropdown({
  snapshots,
  selectedSnapshot,
  setSelectedSnapshot,
}: Readonly<{
  snapshots: DistributionPlanSnapshot[];
  selectedSnapshot: DistributionPlanSnapshot | null;
  setSelectedSnapshot: (snapshot: DistributionPlanSnapshot) => void;
}>) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-relative">
      <Listbox
        by="id"
        value={selectedSnapshot}
        onChange={(value) => {
          if (value) setSelectedSnapshot(value);
        }}
      >
        <LabeledListboxButton
          label={t(locale, "emma.phase.snapshot")}
          value={
            selectedSnapshot?.name ?? t(locale, "emma.phase.selectSnapshot")
          }
        />
        <SelectSnapshotDropdownList snapshots={snapshots} />
      </Listbox>
    </div>
  );
}
