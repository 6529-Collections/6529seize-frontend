"use client";

import type {
  ComponentRandomHoldersWeightItemI,
  ComponentRandomHoldersWeightType,
} from "./ComponentRandomHoldersWeight";

export default function ComponentRandomHoldersWeightItem({
  item,
  activeType,
  radioGroupName,
  onChange,
}: {
  item: ComponentRandomHoldersWeightItemI;
  radioGroupName: string;
  activeType: ComponentRandomHoldersWeightType;
  onChange: (value: ComponentRandomHoldersWeightType) => void;
}) {
  const radioId = `${radioGroupName}-${item.itemType}`;
  const isChecked = activeType === item.itemType;
  return (
    <div className="tw-flex tw-cursor-pointer tw-items-center">
      <input
        type="radio"
        name={radioGroupName}
        id={radioId}
        value={item.itemType}
        checked={isChecked}
        onChange={() => onChange(item.itemType)}
        className="tw-form-radio tw-h-4 tw-w-4 tw-cursor-pointer tw-border-iron-400 tw-bg-iron-900 tw-text-primary-500 focus:tw-ring-primary-500"
      />
      <label
        className="tw-ml-3 tw-block tw-cursor-pointer tw-text-sm tw-font-medium tw-leading-6 tw-text-iron-100"
        htmlFor={radioId}
      >
        {item.name}
      </label>
    </div>
  );
}
