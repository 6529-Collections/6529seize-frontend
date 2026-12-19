import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";
import WaveSettingEditorActions from "./WaveSettingEditorActions";

interface WaveDisableLinksEditorFormProps {
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onCancel: () => void;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly onSave: () => void;
}

export default function WaveDisableLinksEditorForm({
  checked,
  disabled,
  onCancel,
  onCheckedChange,
  onSave,
}: WaveDisableLinksEditorFormProps) {
  const locale = useBrowserLocale();
  return (
    <form
      className="tw-flex tw-flex-col tw-gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <label className="tw-flex tw-cursor-pointer tw-items-start tw-gap-2 tw-text-sm tw-text-iron-100">
        <input
          type="checkbox"
          aria-label={t(
            locale,
            "waves.streamControls.chatSettings.disableLinksAccessibleLabel"
          )}
          autoFocus
          checked={checked}
          disabled={disabled}
          onChange={(event) => onCheckedChange(event.target.checked)}
          className="tw-form-checkbox tw-mt-0.5 tw-h-4 tw-w-4 tw-shrink-0 tw-rounded tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-900 tw-text-primary-500 focus:tw-ring-primary-400 focus:tw-ring-offset-0 disabled:tw-cursor-not-allowed disabled:tw-opacity-50"
        />
        <span>
          {t(
            locale,
            "waves.streamControls.chatSettings.disableLinksAccessibleLabel"
          )}
        </span>
      </label>

      <WaveSettingEditorActions disabled={disabled} onCancel={onCancel} />
    </form>
  );
}
