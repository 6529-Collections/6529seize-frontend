"use client";

import "@/i18n/namespaces/wave-stream-controls";
import "@/i18n/namespaces/wave-art-submission";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import React, { useCallback, useRef } from "react";
import FormSection from "../ui/FormSection";
import ValidationError from "../ui/ValidationError";
import {
  METADATA_VALUE_DESCRIPTION_MAX_LENGTH,
  METADATA_VALUE_TITLE_MAX_LENGTH,
  ADDITIONAL_ACTION_PLAN_MAX_LENGTH,
} from "../utils/submissionMetadata";

const TITLE_CHARACTER_DANGER_THRESHOLD = 245;
const DESCRIPTION_CHARACTER_DANGER_THRESHOLD = 7600;

interface ArtworkDetailsBaseProps {
  readonly title: string;
  readonly description: string;
  readonly onTitleChange: (title: string) => void;
  readonly onDescriptionChange: (description: string) => void;
  readonly titleError?: string | null | undefined;
  readonly descriptionError?: string | null | undefined;
  readonly onTitleBlur?: (() => void) | undefined;
  readonly onDescriptionBlur?: (() => void) | undefined;
  readonly showRequiredMarkers?: boolean | undefined;
  readonly size?: "default" | "sm" | undefined;
}

type ArtworkDetailsAdditionalActionProps =
  | {
      readonly showAdditionalActionPromised: true;
      readonly isAdditionalActionPromised: boolean;
      readonly onAdditionalActionPromisedChange: (value: boolean) => void;
      readonly additionalActionPlan: string;
      readonly onAdditionalActionPlanChange: (value: string) => void;
    }
  | {
      readonly showAdditionalActionPromised?: false | undefined;
      readonly isAdditionalActionPromised?: boolean | undefined;
      readonly onAdditionalActionPromisedChange?: undefined;
      readonly additionalActionPlan?: undefined;
      readonly onAdditionalActionPlanChange?: undefined;
    };

type ArtworkDetailsProps = ArtworkDetailsBaseProps &
  ArtworkDetailsAdditionalActionProps;

const getFieldStateClass = (hasError: boolean, isFilled: boolean): string => {
  if (hasError) {
    return "tw-ring-red";
  }

  if (isFilled) {
    return "tw-ring-emerald-600/45 desktop-hover:hover:tw-ring-emerald-600/55 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:hover:tw-ring-primary-400";
  }

  return "tw-ring-iron-700 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:hover:tw-ring-primary-400 desktop-hover:hover:tw-ring-iron-650";
};

const getLabelStateClass = (hasError: boolean): string => {
  if (hasError) {
    return "tw-text-red";
  }

  return "group-focus-visible-within:tw-text-primary-400 tw-text-iron-300";
};

const FieldCharacterCount = ({
  length,
  maxLength,
  dangerThreshold,
  locale,
}: {
  readonly length: number;
  readonly maxLength: number;
  readonly dangerThreshold: number;
  readonly locale: SupportedLocale;
}) => {
  const isAtLimit = length >= maxLength;
  const isDanger = length >= dangerThreshold;
  const isNearLimit = length >= Math.floor(maxLength * 0.9);
  let colorClass = "tw-text-iron-500";

  if (isNearLimit) {
    colorClass = "tw-text-amber-400";
  }

  if (isDanger) {
    colorClass = "tw-text-orange-400";
  }

  if (isAtLimit) {
    colorClass = "tw-text-red";
  }

  return (
    <span
      className={`tw-ml-auto tw-flex-shrink-0 tw-text-xs tw-font-medium ${colorClass}`}
    >
      {formatInteger(locale, length)} / {formatInteger(locale, maxLength)}
    </span>
  );
};

/** Mark the artist's declaration independently of the optional plan text. */
const AdditionalActionPromiseCheckbox = ({
  checked,
  onChange,
}: {
  readonly checked: boolean;
  readonly onChange: (value: boolean) => void;
}) => {
  const locale = useBrowserLocale();
  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange(event.currentTarget.checked);
    },
    [onChange]
  );

  return (
    <label
      htmlFor="field-additional-action-promised"
      className="tw-flex tw-min-h-11 tw-cursor-pointer tw-items-start tw-gap-3"
    >
      <input
        id="field-additional-action-promised"
        name="isAdditionalActionPromised"
        type="checkbox"
        checked={checked}
        onChange={handleChange}
        aria-labelledby="additional-action-label"
        aria-describedby="additional-action-help"
        className="tw-form-checkbox tw-mt-0.5 tw-h-4 tw-w-4 tw-flex-shrink-0 tw-cursor-pointer tw-rounded tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-800 tw-text-primary-400 focus:tw-ring-primary-400 focus:tw-ring-offset-0"
      />
      <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
        <span
          id="additional-action-label"
          className="tw-text-sm tw-font-medium tw-text-iron-100"
        >
          {t(locale, "memes.additionalAction.label")}
        </span>
        <span
          id="additional-action-help"
          className="tw-text-pretty tw-text-xs tw-leading-5 tw-text-iron-400"
        >
          {t(locale, "memes.additionalAction.help")}
        </span>
      </span>
    </label>
  );
};

/** Edit and count the trimmed public plan, retaining errors for over-limit restored values. */
const AdditionalActionPlanField = ({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}) => {
  const locale = useBrowserLocale();
  const planLength = value.trim().length;
  const hasError = planLength > ADDITIONAL_ACTION_PLAN_MAX_LENGTH;
  return (
    <div className="tw-mt-3 tw-space-y-2">
      <label
        htmlFor="field-additional-action-plan"
        className="tw-text-sm tw-font-medium tw-text-iron-100"
      >
        {t(locale, "memes.additionalAction.planLabel")}
      </label>
      <p
        id="additional-action-plan-help"
        className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400"
      >
        {t(locale, "memes.additionalAction.planHelp")}
      </p>
      <textarea
        id="field-additional-action-plan"
        name="additional_action_plan"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        rows={5}
        maxLength={ADDITIONAL_ACTION_PLAN_MAX_LENGTH}
        aria-invalid={hasError}
        aria-describedby={`additional-action-plan-help additional-action-plan-count${hasError ? " additional-action-plan-error" : ""}`}
        className={`tw-form-textarea tw-w-full tw-resize-y tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-3 tw-py-2.5 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 sm:tw-text-sm ${getFieldStateClass(hasError, false)}`}
      />
      <div id="additional-action-plan-count" className="tw-flex tw-justify-end">
        <FieldCharacterCount
          length={planLength}
          maxLength={ADDITIONAL_ACTION_PLAN_MAX_LENGTH}
          dangerThreshold={4750}
          locale={locale}
        />
      </div>
      {hasError && (
        <p
          id="additional-action-plan-error"
          role="alert"
          className="tw-m-0 tw-text-sm tw-text-red"
        >
          {t(locale, "memes.additionalAction.tooLong", {
            limit: formatInteger(locale, ADDITIONAL_ACTION_PLAN_MAX_LENGTH),
          })}
        </p>
      )}
    </div>
  );
};

/**
 * ArtworkDetails - Component for the artwork title and description fields
 *
 * Extreme simplification using uncontrolled inputs with refs for maximum performance
 */
const ArtworkDetails: React.FC<ArtworkDetailsProps> = (props) => {
  const locale = useBrowserLocale();
  const {
    title,
    description,
    onTitleChange,
    onDescriptionChange,
    titleError,
    descriptionError,
    onTitleBlur,
    onDescriptionBlur,
    showRequiredMarkers = false,
    size = "default",
  } = props;
  // Refs to track input elements directly
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const resizeDescriptionTextarea = useCallback(
    (textarea: HTMLTextAreaElement | null) => {
      if (!textarea) return;

      textarea.style.height = "auto";
      textarea.style.height = `${textarea.scrollHeight}px`;
    },
    []
  );

  // Sync refs with props when they change
  React.useEffect(() => {
    if (titleRef.current && titleRef.current.value !== title) {
      titleRef.current.value = title;
    }
  }, [title]);

  React.useEffect(() => {
    if (
      descriptionRef.current &&
      descriptionRef.current.value !== description
    ) {
      descriptionRef.current.value = description;
    }

    resizeDescriptionTextarea(descriptionRef.current);
  }, [description, resizeDescriptionTextarea]);

  // Handle blur events - only update parent state when user finishes typing
  const handleTitleBlur = useCallback(() => {
    // Call parent blur handler for validation
    if (onTitleBlur) {
      onTitleBlur();
    }
  }, [onTitleBlur]);

  const handleDescriptionBlur = useCallback(() => {
    // Call parent blur handler for validation
    if (onDescriptionBlur) {
      onDescriptionBlur();
    }
  }, [onDescriptionBlur]);

  const handleTitleInput = useCallback(
    (event: React.FormEvent<HTMLInputElement>) => {
      onTitleChange(event.currentTarget.value);
    },
    [onTitleChange]
  );

  const handleDescriptionInput = useCallback(
    (event: React.FormEvent<HTMLTextAreaElement>) => {
      const textarea = event.currentTarget;
      const nextDescription = textarea.value.slice(
        0,
        METADATA_VALUE_DESCRIPTION_MAX_LENGTH
      );

      if (textarea.value !== nextDescription) {
        textarea.value = nextDescription;
      }

      onDescriptionChange(nextDescription);
      resizeDescriptionTextarea(textarea);
    },
    [onDescriptionChange, resizeDescriptionTextarea]
  );

  // Check if fields are filled
  const isTitleFilled = title.trim().length > 0;
  const isDescriptionFilled = description.trim().length > 0;
  const titleStateClass = getFieldStateClass(
    Boolean(titleError),
    isTitleFilled
  );
  const descriptionStateClass = getFieldStateClass(
    Boolean(descriptionError),
    isDescriptionFilled
  );
  const titleLabelStateClass = getLabelStateClass(Boolean(titleError));
  const descriptionLabelStateClass = getLabelStateClass(
    Boolean(descriptionError)
  );
  const titleLength = title.length;
  const descriptionLength = description.length;

  return (
    <FormSection
      title={t(locale, "waves.artSubmission.details.artworkDetailsTitle")}
      titleClassName="tw-text-base tw-font-semibold tw-text-iron-100 tw-tracking-tight tw-mb-2"
    >
      <div className="tw-grid tw-grid-cols-1 tw-gap-8">
        <div className="tw-group tw-relative">
          <div className="tw-relative">
            <label
              htmlFor="field-title"
              className={`tw-absolute -tw-top-2 tw-left-3 tw-z-10 tw-bg-iron-900 tw-px-1 tw-font-medium tw-transition-all ${size === "sm" ? "tw-text-[11px]" : "tw-text-xs"} ${titleLabelStateClass}`}
            >
              {t(locale, "waveStreamControls.remaining.artworkTitle")}
              {showRequiredMarkers && (
                <>
                  {" "}
                  <span aria-hidden="true" className="tw-text-iron-500">
                    *
                  </span>
                </>
              )}
            </label>

            <div className="tw-relative tw-rounded-xl tw-bg-iron-950 tw-transition-all tw-duration-200">
              <input
                ref={titleRef}
                id="field-title"
                name="title"
                type="text"
                maxLength={METADATA_VALUE_TITLE_MAX_LENGTH}
                defaultValue={title || ""}
                onInput={handleTitleInput}
                onBlur={handleTitleBlur}
                aria-invalid={!!titleError}
                aria-required={showRequiredMarkers}
                aria-describedby={titleError ? "title-error" : undefined}
                data-field="title"
                className={`tw-form-input tw-w-full tw-cursor-text tw-rounded-lg tw-border-0 tw-bg-iron-900 ${size === "sm" ? "tw-px-3 tw-py-2.5" : "tw-px-4 tw-py-3.5"} tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 tw-transition-all tw-duration-500 tw-ease-in-out placeholder:tw-text-iron-500 sm:tw-text-sm ${titleStateClass} ${
                  isTitleFilled && !titleError ? "tw-pr-10" : ""
                } `}
              />

              {/* Title checkmark */}
              {isTitleFilled && !titleError && (
                <div
                  className={`tw-pointer-events-none tw-absolute tw-inset-y-0 tw-flex tw-items-center ${
                    size === "sm" ? "tw-right-2.5" : "tw-right-3"
                  }`}
                >
                  <CheckCircleIcon
                    className={`tw-flex-shrink-0 tw-text-emerald-500 ${
                      size === "sm"
                        ? "tw-h-[18px] tw-w-[18px]"
                        : "tw-h-5 tw-w-5"
                    }`}
                  />
                </div>
              )}
            </div>
            <div className="tw-mt-1.5 tw-flex tw-items-start tw-gap-3">
              <ValidationError
                error={titleError}
                id="title-error"
                className="tw-mt-0 tw-min-w-0 tw-flex-1"
              />
              <FieldCharacterCount
                length={titleLength}
                maxLength={METADATA_VALUE_TITLE_MAX_LENGTH}
                dangerThreshold={TITLE_CHARACTER_DANGER_THRESHOLD}
                locale={locale}
              />
            </div>
          </div>
        </div>

        <div className="tw-group tw-relative">
          <div className="tw-relative">
            <label
              htmlFor="field-description"
              className={`tw-absolute -tw-top-2 tw-left-3 tw-z-10 tw-bg-iron-900 tw-px-1 tw-font-medium tw-transition-all ${size === "sm" ? "tw-text-[11px]" : "tw-text-xs"} ${descriptionLabelStateClass}`}
            >
              {t(locale, "common.description")}
              {showRequiredMarkers && (
                <>
                  {" "}
                  <span aria-hidden="true" className="tw-text-iron-500">
                    *
                  </span>
                </>
              )}
            </label>

            <div className="tw-relative tw-rounded-xl tw-bg-iron-950 tw-transition-all tw-duration-200">
              <textarea
                ref={descriptionRef}
                id="field-description"
                name="description"
                defaultValue={description || ""}
                onInput={handleDescriptionInput}
                onBlur={handleDescriptionBlur}
                rows={4}
                aria-invalid={!!descriptionError}
                aria-required={showRequiredMarkers}
                aria-describedby={
                  descriptionError ? "description-error" : undefined
                }
                data-field="description"
                data-max-length={METADATA_VALUE_DESCRIPTION_MAX_LENGTH}
                className={`tw-form-textarea tw-w-full tw-cursor-text tw-resize-none tw-overflow-hidden tw-rounded-lg tw-border-0 tw-bg-iron-900 ${size === "sm" ? "tw-px-3 tw-py-2.5" : "tw-px-4 tw-py-3.5"} tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 tw-transition-all tw-duration-500 tw-ease-in-out placeholder:tw-text-iron-500 sm:tw-text-sm ${descriptionStateClass} ${
                  isDescriptionFilled && !descriptionError ? "tw-pr-10" : ""
                } `}
              />

              {/* Description checkmark */}
              {isDescriptionFilled && !descriptionError && (
                <div
                  className={`tw-pointer-events-none tw-absolute ${
                    size === "sm"
                      ? "tw-right-2.5 tw-top-2.5"
                      : "tw-right-3 tw-top-3"
                  }`}
                >
                  <CheckCircleIcon
                    className={`tw-flex-shrink-0 tw-text-emerald-500 ${
                      size === "sm"
                        ? "tw-h-[18px] tw-w-[18px]"
                        : "tw-h-5 tw-w-5"
                    }`}
                  />
                </div>
              )}
            </div>
            <div className="tw-mt-1.5 tw-flex tw-items-start tw-gap-3">
              <ValidationError
                error={descriptionError}
                id="description-error"
                className="tw-mt-0 tw-min-w-0 tw-flex-1"
              />
              <FieldCharacterCount
                length={descriptionLength}
                maxLength={METADATA_VALUE_DESCRIPTION_MAX_LENGTH}
                dangerThreshold={DESCRIPTION_CHARACTER_DANGER_THRESHOLD}
                locale={locale}
              />
            </div>
          </div>

          {props.showAdditionalActionPromised === true ? (
            <div className="tw-mt-4 tw-rounded-lg tw-bg-iron-900/70 tw-px-3 tw-py-3 tw-ring-1 tw-ring-iron-800 tw-transition-colors desktop-hover:hover:tw-ring-iron-700">
              <AdditionalActionPromiseCheckbox
                checked={props.isAdditionalActionPromised}
                onChange={props.onAdditionalActionPromisedChange}
              />
              {props.isAdditionalActionPromised && (
                <AdditionalActionPlanField
                  value={props.additionalActionPlan}
                  onChange={props.onAdditionalActionPlanChange}
                />
              )}
            </div>
          ) : null}
        </div>
      </div>
    </FormSection>
  );
};

// Use memo to prevent unnecessary re-renders
export default React.memo(ArtworkDetails);
