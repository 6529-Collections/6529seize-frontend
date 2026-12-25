"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import React, { useCallback, useEffect, useRef } from "react";
import { TraitWrapper } from "./TraitWrapper";
import type { TraitsData } from "../submission/types/TraitsData";

type BooleanTraitProps = {
  readonly readOnly?: boolean | undefined;
  readonly label: string;
  readonly field: keyof TraitsData;
  readonly className?: string | undefined;
  readonly error?: string | null | undefined;
  readonly onBlur?: ((field: keyof TraitsData) => void) | undefined;
  readonly traits: TraitsData;
  readonly updateBoolean: (field: keyof TraitsData, value: boolean) => void;
};

/**
 * Simplified BooleanTrait component using a ref-based approach
 * Similar to our solution for text and number inputs
 */
export const BooleanTrait: React.FC<BooleanTraitProps> = React.memo(
  ({
    label,
    field,
    traits,
    updateBoolean,
    className,
    error,
    onBlur,
    readOnly,
  }) => {
    const locale = useBrowserLocale();
    // Use a ref to track the current value to avoid React re-render cycles
    const valueRef = useRef<boolean>(Boolean(traits[field]));
    // Use ref for UI state
    const uiStateRef = useRef<HTMLDivElement>(null);

    // Update value ref when traits change
    useEffect(() => {
      valueRef.current = Boolean(traits[field]);
      updateUIState();
    }, [traits, field]);

    // Direct DOM manipulation to update UI without re-renders
    function updateUIState() {
      if (!uiStateRef.current) return;

      const yesButton = uiStateRef.current.querySelector(".yes-button");
      const noButton = uiStateRef.current.querySelector(".no-button");

      if (valueRef.current) {
        yesButton?.classList.add(
          "tw-bg-primary-400/30",
          "tw-ring-primary-400/60",
          "tw-text-primary-300"
        );
        yesButton?.classList.remove(
          "tw-bg-iron-800/50",
          "tw-ring-iron-700/50",
          "tw-text-iron-400"
        );

        noButton?.classList.remove(
          "tw-bg-primary-400/30",
          "tw-ring-primary-400/60",
          "tw-text-primary-300"
        );
        noButton?.classList.add(
          "tw-bg-iron-800/50",
          "tw-ring-iron-700/50",
          "tw-text-iron-400"
        );
      } else {
        yesButton?.classList.remove(
          "tw-bg-primary-400/30",
          "tw-ring-primary-400/60",
          "tw-text-primary-300"
        );
        yesButton?.classList.add(
          "tw-bg-iron-800/50",
          "tw-ring-iron-700/50",
          "tw-text-iron-400"
        );

        noButton?.classList.add(
          "tw-bg-primary-400/30",
          "tw-ring-primary-400/60",
          "tw-text-primary-300"
        );
        noButton?.classList.remove(
          "tw-bg-iron-800/50",
          "tw-ring-iron-700/50",
          "tw-text-iron-400"
        );
      }
    }

    // Click handlers with direct DOM manipulation
    const handleYesClick = useCallback(() => {
      valueRef.current = true;
      updateBoolean(field, true);
      updateUIState();

      // Trigger onBlur if provided (for validation)
      if (onBlur) {
        onBlur(field);
      }
    }, [field, updateBoolean, onBlur]);

    const handleNoClick = useCallback(() => {
      valueRef.current = false;
      updateBoolean(field, false);
      updateUIState();

      // Trigger onBlur if provided (for validation)
      if (onBlur) {
        onBlur(field);
      }
    }, [field, updateBoolean, onBlur]);

    // Check if field is filled (explicitly set to true or false)
    const isFieldFilled = React.useMemo(() => {
      const currentValue = traits[field] as boolean;
      return currentValue === true || currentValue === false;
    }, [traits, field]);

    return (
      <TraitWrapper
        label={label}
        isBoolean={true}
        readOnly={readOnly}
        className={className}
        error={error}
        id={`field-${field}`}
        isFieldFilled={isFieldFilled}
      >
        <div ref={uiStateRef} className="tw-flex tw-gap-1" data-field={field}>
          <button
            disabled={readOnly}
            aria-pressed={Boolean(traits[field])}
            onClick={handleYesClick}
            className={`yes-button tw-rounded-md tw-border-0 tw-px-3.5 tw-py-1.5 tw-text-[11px] tw-font-semibold tw-shadow-sm tw-ring-1 tw-ring-inset tw-transition-all focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 ${
              traits[field]
                ? "tw-bg-primary-400/30 tw-text-primary-300 tw-ring-primary-400/60"
                : "tw-bg-iron-800/50 tw-text-iron-400 tw-ring-iron-700/50"
            } hover:tw-brightness-125`}
            type="button"
          >
            {t(locale, "common.yes")}
          </button>
          <button
            disabled={readOnly}
            aria-pressed={traits[field] === false}
            onClick={handleNoClick}
            className={`no-button tw-rounded-md tw-border-0 tw-px-3.5 tw-py-1.5 tw-text-[11px] tw-font-semibold tw-shadow-sm tw-ring-1 tw-ring-inset tw-transition-all focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 ${
              traits[field] === false
                ? "tw-bg-primary-400/30 tw-text-primary-300 tw-ring-primary-400/60"
                : "tw-bg-iron-800/50 tw-text-iron-400 tw-ring-iron-700/50"
            } hover:tw-brightness-125`}
            type="button"
          >
            {t(locale, "common.no")}
          </button>
        </div>
      </TraitWrapper>
    );
  },
  (prevProps, nextProps) => {
    // Memoization check for performance
    return (
      prevProps.field === nextProps.field &&
      prevProps.label === nextProps.label &&
      prevProps.traits[prevProps.field] === nextProps.traits[nextProps.field] &&
      prevProps.error === nextProps.error &&
      prevProps.readOnly === nextProps.readOnly
    );
  }
);

BooleanTrait.displayName = "BooleanTrait";
