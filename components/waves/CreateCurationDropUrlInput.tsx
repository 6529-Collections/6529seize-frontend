"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-composition";
import { forwardRef, useId } from "react";

interface CreateCurationDropUrlInputProps {
  readonly value: string;
  readonly disabled: boolean;
  readonly isInvalid: boolean;
  readonly helperText?: string | undefined;
  readonly showHelperText?: boolean | undefined;
  readonly scrollMarginTopClassName?: string | undefined;
  readonly canonicalUrl: string | null;
  readonly placeholder?: string | undefined;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
  readonly onSubmit: () => void;
}

const CreateCurationDropUrlInput = forwardRef<
  HTMLInputElement,
  CreateCurationDropUrlInputProps
>(
  (
    {
      value,
      disabled,
      isInvalid,
      helperText,
      showHelperText = true,
      scrollMarginTopClassName,
      canonicalUrl,
      placeholder,
      onChange,
      onBlur,
      onSubmit,
    },
    ref
  ) => {
    const locale = useBrowserLocale();
    const inputId = useId();
    const helperId = useId();
    const inputRingClasses = isInvalid
      ? "tw-ring-red-500 focus:tw-ring-red-500"
      : "tw-ring-iron-500 hover:tw-ring-iron-400 focus:tw-ring-primary-300";

    return (
      <div className="tw-flex tw-w-full tw-flex-col">
        <label htmlFor={inputId} className="tw-sr-only">
          {t(locale, "waves.composition.curatedSubmission.curationUrl")}
        </label>
        <input
          ref={ref}
          id={inputId}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={value}
          disabled={disabled}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") {
              return;
            }
            event.preventDefault();
            onSubmit();
          }}
          placeholder={
            placeholder ?? t(locale, "waveComposition.curation.urlPlaceholder")
          }
          className={`tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-2.5 tw-pl-3 tw-pr-3 tw-text-base tw-font-normal tw-leading-6 tw-text-white tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 focus:tw-bg-iron-950 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none sm:tw-text-sm ${inputRingClasses} ${
            disabled ? "tw-cursor-default tw-opacity-50" : ""
          } ${scrollMarginTopClassName ?? ""}`}
          aria-invalid={isInvalid}
          aria-describedby={showHelperText ? helperId : undefined}
        />
        {showHelperText && (
          <div className="tw-mt-1 tw-min-h-[1rem]">
            <p
              id={helperId}
              role={isInvalid ? "alert" : undefined}
              aria-live="polite"
              className={`tw-text-xs ${
                isInvalid ? "tw-text-red-400" : "tw-text-iron-400"
              }`}
            >
              {helperText}
            </p>
          </div>
        )}
        {canonicalUrl && canonicalUrl !== value.trim() && (
          <p className="tw-[overflow-wrap:anywhere] tw-text-[11px] tw-text-iron-400">
            {t(locale, "waveComposition.submissionPreviewLabel")} {canonicalUrl}
          </p>
        )}
      </div>
    );
  }
);

CreateCurationDropUrlInput.displayName = "CreateCurationDropUrlInput";

export default CreateCurationDropUrlInput;
