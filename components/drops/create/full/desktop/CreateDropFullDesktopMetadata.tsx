"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import CreateDropMetadataItems from "@/components/drops/create/utils/metadata/CreateDropMetadataItems";
import TooltipIconButton from "@/components/common/TooltipIconButton";
import type { DropMetadata } from "@/entities/IDrop";
import { faPlus } from "@fortawesome/free-solid-svg-icons";
import { useId, useRef, useState } from "react";

export default function CreateDropFullDesktopMetadata({
  metadata,
  onMetadataEdit,
  onMetadataRemove,
  disabled = false,
}: {
  readonly metadata: DropMetadata[];
  readonly onMetadataEdit: (param: DropMetadata) => void;
  readonly onMetadataRemove: (key: string) => void;
  readonly disabled?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  const headingId = useId();
  const categoryLabel = t(locale, "waves.metadata.category");
  const valueLabel = t(locale, "waves.metadata.value");
  const [key, setKey] = useState<string | null>(null);
  const [value, setValue] = useState<string | null>(null);

  const metadataKeyRef = useRef<HTMLInputElement>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (disabled) {
      return;
    }
    if (key && value) {
      onMetadataEdit({ data_key: key, data_value: value });
      setKey(null);
      setValue(null);
      metadataKeyRef.current?.focus();
    }
  };

  return (
    <div>
      <p
        id={headingId}
        className="tw-mb-0 tw-block tw-text-sm tw-font-medium tw-text-iron-300"
      >
        {t(locale, "waves.metadata.title")}
      </p>
      <form
        aria-labelledby={headingId}
        onSubmit={onSubmit}
        className="tw-mt-1.5 tw-flex tw-w-full tw-items-center tw-gap-x-3"
      >
        <div className="tw-w-full">
          <input
            ref={metadataKeyRef}
            type="text"
            placeholder={categoryLabel}
            aria-label={categoryLabel}
            value={key ?? ""}
            onChange={(e) => {
              if (!disabled) {
                setKey(e.target.value);
              }
            }}
            disabled={disabled}
            maxLength={100}
            className="tw-form-input tw-block tw-w-full tw-appearance-none tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-py-2.5 tw-pr-3 tw-text-md tw-font-normal tw-leading-6 tw-text-iron-50 tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-800 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-700 focus:tw-bg-iron-900 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400"
          />
        </div>
        <div className="tw-w-full">
          <input
            type="text"
            placeholder={valueLabel}
            aria-label={valueLabel}
            value={value ?? ""}
            onChange={(e) => {
              if (!disabled) {
                setValue(e.target.value);
              }
            }}
            disabled={disabled}
            maxLength={500}
            className="tw-form-input tw-block tw-w-full tw-appearance-none tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-py-2.5 tw-pr-3 tw-text-md tw-font-normal tw-leading-6 tw-text-iron-50 tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-800 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-700 focus:tw-bg-iron-900 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400"
          />
        </div>
        <TooltipIconButton
          type="submit"
          aria-label={t(locale, "waves.metadata.addMetadata")}
          tooltipText={t(locale, "waves.metadata.addMetadata")}
          tooltipWidth="tw-w-32"
          tooltipPosition="top"
          icon={faPlus}
          iconClassName="tw-size-4 tw-text-current"
          disabled={disabled}
          className="!tw-size-8 !tw-rounded-lg !tw-bg-iron-800 tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-white/10 tw-transition tw-duration-300 tw-ease-out after:tw-absolute after:-tw-inset-1.5 after:tw-content-[''] disabled:tw-cursor-not-allowed disabled:tw-opacity-50 desktop-hover:hover:!tw-bg-iron-700 desktop-hover:hover:tw-text-iron-200 desktop-hover:hover:tw-ring-white/15"
        />
      </form>
      <CreateDropMetadataItems
        items={metadata}
        onMetadataRemove={onMetadataRemove}
        disabled={disabled}
      />
    </div>
  );
}
