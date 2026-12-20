"use client";

import React, { useCallback, useMemo, useRef } from "react";
import { useDebounce } from "react-use";
import { TraitWrapper } from "./TraitWrapper";
import type { TraitsData } from "../submission/types/TraitsData";

interface NumberTraitProps {
  readonly label: string;
  readonly field: keyof TraitsData;
  readonly className?: string | undefined;
  readonly error?: string | null | undefined;
  readonly onBlur?: ((field: keyof TraitsData) => void) | undefined;
  readonly readOnly?: boolean | undefined;
  readonly min: number;
  readonly max: number;
  readonly traits: TraitsData;
  readonly updateNumber: (field: keyof TraitsData, value: number) => void;
  readonly showRequiredMarker?: boolean | undefined;
  readonly size?: "default" | "sm" | undefined;
}

/**
 * Improved number input component with better UX for handling zero values
 * Without min/max constraints
 */
export const NumberTrait: React.FC<NumberTraitProps> = React.memo(
  ({
    label,
    field,
    traits,
    updateNumber,
    readOnly = false,
    min,
    max,
    className,
    error,
    onBlur,
    showRequiredMarker = false,
    size = "default",
  }) => {
    // Use a ref for direct DOM access
    const inputRef = useRef<HTMLInputElement>(null);

    // Update when props change
    React.useEffect(() => {
      const value = (traits[field] as number) ?? 0;
      // Update input value only if it's different to avoid cursor jumping
      if (inputRef.current && Number(inputRef.current.value) !== value) {
        inputRef.current.value = String(value);
      }
    }, [traits, field]);

    // Handle focus to clear the field when it contains just 0
    const handleFocus = useCallback((e: React.FocusEvent<HTMLInputElement>) => {
      // When focusing, if the value is 0, clear the field for better UX
      if (e.target.value === "0") {
        e.target.value = "";
      }
    }, []);

    // Handle blur (when the user finishes typing)
    const handleBlur = useCallback(() => {
      if (inputRef.current) {
        // Get the current value from the input
        let newValue: number;

        // If the field is empty, default to 0
        if (inputRef.current.value === "") {
          newValue = 0;
          inputRef.current.value = "0";
        } else {
          newValue = Number(inputRef.current.value);
        }

        // Parse and validate the number
        if (isNaN(newValue)) {
          newValue = 0;
          inputRef.current.value = "0";
        }

        // Apply min/max constraints if provided
        if (min !== undefined && newValue < min) {
          newValue = min;
          inputRef.current.value = String(min);
        }

        if (max !== undefined && newValue > max) {
          newValue = max;
          inputRef.current.value = String(max);
        }

        // Only update if the value has changed
        if (newValue !== (traits[field] as number)) {
          updateNumber(field, newValue);
        }

        // Call parent onBlur if provided
        if (onBlur) {
          onBlur(field);
        }
      }
    }, [field, traits, updateNumber, min, max, onBlur]);

    // Store current input for debounce
    const [debouncedValue, setDebouncedValue] = React.useState<string>("");

    // Update traits when debounced value changes
    useDebounce(
      () => {
        if (debouncedValue !== "") {
          let newValue = Number(debouncedValue);
          if (!isNaN(newValue) && isFinite(newValue)) {
            // Apply min/max constraints if provided
            if (min !== undefined && newValue < min) {
              newValue = min;
            }

            if (max !== undefined && newValue > max) {
              newValue = max;
            }

            if (newValue !== (traits[field] as number)) {
              updateNumber(field, newValue);
            }
          }
        }
      },
      400, // 400ms is a good balance for typing pauses
      [debouncedValue]
    );

    // Handle change for typing and increment/decrement buttons
    const handleChange = useCallback(
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setDebouncedValue(value);
        setCurrentInputValue(value); // Update for real-time checkmark

        // For increment/decrement buttons, also immediately update
        if (value !== "") {
          let newValue = Number(value);
          if (!isNaN(newValue) && isFinite(newValue)) {
            // Apply min/max constraints if provided
            if (min !== undefined && newValue < min) {
              newValue = min;
            }

            if (max !== undefined && newValue > max) {
              newValue = max;
            }

            updateNumber(field, newValue);
          }
        }
      },
      [field, updateNumber, min, max]
    );

    // Track current input value for real-time checkmark updates
    const [currentInputValue, setCurrentInputValue] = React.useState<string>(
      String((traits[field] as number) ?? 0)
    );

    // Update currentInputValue when traits change from outside
    React.useEffect(() => {
      const traitValue = (traits[field] as number) ?? 0;
      setCurrentInputValue(String(traitValue));
    }, [traits, field]);

    const isFieldFilled = useMemo(() => {
      const n = Number.parseFloat(currentInputValue);
      if (!Number.isFinite(n)) return false;
      if (n === 0) return false;
      if (min !== undefined && n < min) return false;
      if (max !== undefined && n > max) return false;
      return true;
    }, [currentInputValue, min, max]);

    // Determine input state styling
    let stateClassName: string;
    if (readOnly) {
      stateClassName = isFieldFilled
        ? "tw-bg-iron-800 tw-ring-emerald-700/40 tw-opacity-70 tw-cursor-not-allowed tw-text-iron-500"
        : "tw-bg-iron-800 tw-ring-iron-700 tw-opacity-70 tw-cursor-not-allowed tw-text-iron-500";
    } else if (error) {
      stateClassName = "tw-bg-iron-900 tw-ring-red tw-cursor-text";
    } else if (isFieldFilled) {
      stateClassName =
        "tw-bg-iron-900 tw-ring-emerald-600/45 desktop-hover:hover:tw-ring-emerald-600/55 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:hover:tw-ring-primary-400 tw-cursor-text";
    } else {
      stateClassName =
        "tw-bg-iron-900 tw-ring-iron-700 desktop-hover:hover:tw-ring-iron-650 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:hover:tw-ring-primary-400 tw-cursor-text";
    }

    // Determine padding for checkmark
    const paddingClassName = isFieldFilled && !error ? "tw-pr-10" : "";

    return (
      <TraitWrapper
        label={label}
        readOnly={readOnly}
        className={className}
        error={error}
        id={`field-${field}`}
        isFieldFilled={isFieldFilled}
        showRequiredMarker={showRequiredMarker}
        size={size}
      >
        <input
          ref={inputRef}
          type="number"
          defaultValue={(traits[field] as number) ?? 0}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          readOnly={readOnly}
          min={min}
          max={max}
          className={`tw-form-input tw-w-full tw-rounded-lg tw-border-0 ${size === "sm" ? "tw-px-3 tw-py-2.5" : "tw-px-4 tw-py-3.5"} tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 tw-transition-colors tw-duration-200 tw-ease-in-out placeholder:tw-text-iron-500 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none sm:tw-text-sm [&::-webkit-inner-spin-button]:tw-appearance-none [&::-webkit-outer-spin-button]:tw-appearance-none ${stateClassName} ${paddingClassName}`}
          style={{
            MozAppearance: "textfield",
            WebkitAppearance: "none",
          }}
          onWheel={(e) => e.currentTarget.blur()}
        />
      </TraitWrapper>
    );
  }
);

NumberTrait.displayName = "NumberTrait";
