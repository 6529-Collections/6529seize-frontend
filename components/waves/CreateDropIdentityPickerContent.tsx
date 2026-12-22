"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-composition";
import "@/i18n/namespaces/wave-interactions";
import type { MessageLocale } from "@/i18n/locales";
import IdentitySearch, {
  IdentitySearchSize,
} from "@/components/utils/input/identity/IdentitySearch";
import type { SelectableIdentityOption } from "@/components/utils/input/profile-search/getSelectableIdentity";
import { ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted } from "@/generated/models/ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted";

interface CreateDropIdentityPickerContentProps {
  readonly mode: ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted;
  readonly selectedIdentity: SelectableIdentityOption | null;
  readonly disabled: boolean;
  readonly errorMessage: string | null;
  readonly autoFocus?: boolean | undefined;
  readonly onSelect: (selection: SelectableIdentityOption) => void;
}

const getHelperText = (
  locale: MessageLocale,
  mode: ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted
) => {
  switch (mode) {
    case ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted.OnlyOthers:
      return t(locale, "waves.interactions.identity.searchOthers");
    case ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted.Everyone:
      return t(locale, "waves.interactions.identity.searchAnyone");
    case ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted.OnlyMyself:
      return t(locale, "waves.interactions.identity.automatic");
  }
};

export default function CreateDropIdentityPickerContent({
  mode,
  selectedIdentity,
  disabled,
  errorMessage,
  autoFocus = true,
  onSelect,
}: CreateDropIdentityPickerContentProps) {
  const locale = useBrowserLocale();
  const onSelectionChange = disabled
    ? () => {}
    : (selection: SelectableIdentityOption | null) => {
        if (selection) {
          onSelect(selection);
        }
      };

  return (
    <>
      <p className="tw-mb-6 tw-text-sm tw-font-normal tw-text-iron-400">
        {getHelperText(locale, mode)}
      </p>

      <IdentitySearch
        identity={selectedIdentity?.value ?? null}
        selectedDisplayValue={selectedIdentity?.label ?? null}
        setIdentity={() => {}}
        onSelectionChange={onSelectionChange}
        label={t(locale, "waves.composition.dropComposer.searchIdentity")}
        size={IdentitySearchSize.MD}
        autoFocus={autoFocus}
        clearable={false}
        disabled={disabled}
        dropdownListClassName="tw-max-h-[50vh] md:tw-max-h-96 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300"
        error={!!errorMessage}
        errorMessage={errorMessage}
      />

      {disabled && (
        <p className="tw-mb-0 tw-mt-3 tw-text-xs tw-font-medium tw-text-iron-500">
          {t(
            locale,
            "waves.composition.dropComposer.identitySelectionDisabled"
          )}
        </p>
      )}
    </>
  );
}
