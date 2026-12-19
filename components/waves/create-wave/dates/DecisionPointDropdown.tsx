import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-creation-settings";
import { Period } from "@/helpers/Types";
import CreateWaveDropdown from "../utils/CreateWaveDropdown";

interface DecisionPointDropdownProps {
  readonly value: Period;
  readonly onChange: (value: Period) => void;
}

export default function DecisionPointDropdown({
  value,
  onChange,
}: DecisionPointDropdownProps) {
  const locale = useBrowserLocale();
  const options = [
    { value: Period.WEEKS, label: "Weeks" },
    { value: Period.DAYS, label: "Days" },
    { value: Period.HOURS, label: "Hours" },
  ] as const;

  return (
    <CreateWaveDropdown
      value={value}
      options={options}
      ariaLabel={t(locale, "waves.creationSettings.decisionInterval.unitLabel")}
      rounding="right"
      onChange={onChange}
    />
  );
}
