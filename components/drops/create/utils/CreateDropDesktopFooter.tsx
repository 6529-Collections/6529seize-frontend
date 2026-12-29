"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-composition";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import PrimaryButton from "@/components/utils/button/PrimaryButton";
import { CreateDropType } from "../types";

export default function CreateDropDesktopFooter({
  disabled,
  type,
  loading,
  onDrop,
}: {
  readonly disabled: boolean;
  readonly type: CreateDropType;
  readonly loading: boolean;
  readonly onDrop: () => void;
}) {
  const locale = useBrowserLocale();
  const getText = () => {
    switch (type) {
      case CreateDropType.DROP:
        return t(locale, "waves.submissionButtonLabel.defaultDrop");
      case CreateDropType.QUOTE:
        return t(locale, "waves.composition.quoteAction");
      default:
        assertUnreachable(type);
        return "";
    }
  };
  return (
    <div className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-700 tw-pt-4">
      <div className="tw-flex tw-justify-end tw-gap-x-3">
        <PrimaryButton onClicked={onDrop} disabled={disabled} loading={loading}>
          {getText()}
        </PrimaryButton>
      </div>
    </div>
  );
}
