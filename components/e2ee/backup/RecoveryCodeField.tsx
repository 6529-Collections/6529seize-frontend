"use client";

import { useId } from "react";

/**
 * The recovery-code entry of encrypted backup (restore, and the
 * post-quantum flows that derive their key from the same code): a label,
 * a monospace field and the error that explains a refused code.
 */
export function RecoveryCodeField({
  label,
  value,
  error,
  disabled = false,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  /** The message for a refused code, shown and announced under the field. */
  readonly error: string | null;
  readonly disabled?: boolean | undefined;
  readonly onChange: (value: string) => void;
}) {
  const inputId = useId();
  const errorId = useId();
  return (
    <>
      <label
        htmlFor={inputId}
        className="tw-text-sm tw-font-semibold tw-text-iron-200"
      >
        {label}
      </label>
      <textarea
        id={inputId}
        value={value}
        rows={3}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-invalid={error !== null}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        className="tw-w-full tw-resize-none tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-font-mono tw-text-sm tw-text-iron-100 focus:tw-border-primary-400 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400 disabled:tw-opacity-60"
      />
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="tw-m-0 tw-text-sm tw-text-rose-300"
        >
          {error}
        </p>
      ) : null}
    </>
  );
}
