import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { ListboxOption, ListboxOptions } from "@headlessui/react";
import { clsx } from "clsx";
import { DROPDOWN_LISTBOX_FOCUS_CLASSES } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import type { DistributionPlanSnapshot } from "@/components/distribution-plan-tool/build-phases/build-phase/form/BuildPhaseFormConfigModal";
import SelectSnapshotDropdownListItem from "./SelectSnapshotDropdownListItem";

export default function SelectSnapshotDropdownList({
  snapshots,
}: Readonly<{
  snapshots: DistributionPlanSnapshot[];
}>) {
  const locale = useBrowserLocale();
  return (
    <ListboxOptions
      as="ul"
      modal={false}
      className={clsx(
        DROPDOWN_LISTBOX_FOCUS_CLASSES,
        "tw-absolute tw-z-10 tw-mt-1 tw-max-h-60 tw-w-full tw-list-none tw-overflow-auto tw-rounded-lg tw-bg-iron-900 tw-py-2 tw-pl-1.5 tw-pr-1.5 tw-text-base tw-shadow-xl tw-ring-1 tw-ring-inset tw-ring-white/10 sm:tw-text-sm",
        snapshots.length === 0 &&
          "focus-visible:tw-ring-2 focus-visible:tw-ring-iron-400"
      )}
    >
      {snapshots.map((snapshot) => (
        <SelectSnapshotDropdownListItem key={snapshot.id} snapshot={snapshot} />
      ))}
      {snapshots.length === 0 && (
        <ListboxOption
          as="li"
          value={{ id: null }}
          disabled
          className="tw-p-2 tw-text-iron-300"
        >
          {t(locale, "emma.phase.noSnapshots")}
        </ListboxOption>
      )}
    </ListboxOptions>
  );
}
