import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { useId } from "react";
import ComponentRandomHoldersWeightItem from "./ComponentRandomHoldersWeightItem";

export enum ComponentRandomHoldersWeightType {
  OFF = "OFF",
  TOTAL_CARDS = "TOTAL_CARDS",
  UNIQUE_CARDS = "UNIQUE_CARDS",
}

export interface ComponentRandomHoldersWeightItemI {
  itemType: ComponentRandomHoldersWeightType;
  name: string;
}

export default function ComponentRandomHoldersWeight({
  selected,
  onChange,
}: {
  selected: ComponentRandomHoldersWeightType;
  onChange: (value: ComponentRandomHoldersWeightType) => void;
}) {
  const locale = useBrowserLocale();
  const radioGroupName = useId();
  const items: ComponentRandomHoldersWeightItemI[] = [
    {
      itemType: ComponentRandomHoldersWeightType.OFF,
      name: t(locale, "emma.phase.off"),
    },
    {
      itemType: ComponentRandomHoldersWeightType.TOTAL_CARDS,
      name: t(locale, "emma.phase.totalCards"),
    },
    {
      itemType: ComponentRandomHoldersWeightType.UNIQUE_CARDS,
      name: t(locale, "emma.phase.uniqueCards"),
    },
  ];
  return (
    <fieldset>
      <legend className="tw-text-sm tw-font-medium tw-text-iron-100">
        {t(locale, "emma.phase.weightedBy")}
      </legend>
      <div className="tw-space-y-4 sm:tw-flex sm:tw-flex-wrap sm:tw-items-center sm:tw-gap-x-4 sm:tw-gap-y-2 sm:tw-space-y-0">
        {items.map((item) => (
          <ComponentRandomHoldersWeightItem
            item={item}
            radioGroupName={radioGroupName}
            activeType={selected}
            onChange={onChange}
            key={item.itemType}
          />
        ))}
      </div>
    </fieldset>
  );
}
