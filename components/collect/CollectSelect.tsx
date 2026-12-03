"use client";

import NativeSelect from "@/components/utils/select/NativeSelect";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import type { SupportedLocale } from "@/i18n/locales";
import CollectGoalDefinitionMobilePicker from "./CollectGoalDefinitionMobilePicker";

const SELECT_METRICS = { minHeight: 44, x: 12, y: 8, text: "touch" } as const;

export default function CollectSelect({
  label,
  value,
  options,
  locale,
  onChange,
  disabled = false,
  desktopLabelClassName = "tw-block tw-min-w-0 tw-space-y-2 tw-text-xs tw-text-iron-300",
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly locale: SupportedLocale;
  readonly onChange: (value: string) => void;
  readonly disabled?: boolean | undefined;
  readonly desktopLabelClassName?: string | undefined;
}) {
  const mobile = useIsMobileLayoutViewport();
  if (mobile) {
    return (
      <CollectGoalDefinitionMobilePicker
        label={label}
        value={value}
        definitions={options}
        placeholder={options[0]?.label ?? label}
        locale={locale}
        onChange={(next) => {
          if (next !== value) onChange(next);
        }}
        disabled={disabled}
        invalid={false}
      />
    );
  }
  return (
    <label className={desktopLabelClassName}>
      <span>{label}</span>
      <NativeSelect
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        variant="form"
        metrics={SELECT_METRICS}
      >
        {options.map(({ id, label: option }) => (
          <option key={id} value={id}>
            {option}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
