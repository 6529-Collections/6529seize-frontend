"use client";

import { useEnsResolution } from "@/hooks/useEnsResolution";
import { type AriaAttributes, useEffect, useEffectEvent } from "react";
import clsx from "clsx";
import { darkInputClassName } from "../dark-input-styles";

interface EnsAddressInputProps extends Pick<
  AriaAttributes,
  "aria-describedby" | "aria-invalid" | "aria-required"
> {
  readonly id?: string | undefined;
  readonly value?: string;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly autoFocus?: boolean;
  readonly className?: string | undefined;
  readonly variant?: "default" | "dark" | undefined;
  readonly ariaDescribedBy?: string | undefined;
  readonly ariaLabel?: string | undefined;
  readonly ariaInvalid?: boolean | undefined;
  readonly chainId?: number;
  readonly requireEnsResolution?: boolean;
  readonly recipientOnly?: boolean;
  readonly onAddressChange: (address: string) => void;
  readonly onValueChange?: (value: string) => void;
  readonly onLoadingChange?: (isLoading: boolean) => void;
  readonly onError?: (hasError: boolean) => void;
}

const defaultInputClassName =
  "tw-block tw-w-full tw-rounded-md tw-border tw-border-solid tw-border-iron-300 tw-bg-white tw-bg-clip-padding tw-px-3 tw-py-1.5 tw-text-base tw-font-normal tw-leading-6 tw-text-iron-950 tw-transition-[border-color,box-shadow] placeholder:tw-text-iron-600 focus:tw-border-primary-400 focus:tw-bg-white focus:tw-text-iron-950 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-primary-400/30 disabled:tw-bg-iron-100 disabled:tw-opacity-100";

export default function EnsAddressInput({
  id,
  value = "",
  placeholder = "0x... or ENS",
  disabled = false,
  autoFocus = false,
  className,
  variant = "default",
  ariaDescribedBy,
  ariaLabel,
  ariaInvalid,
  "aria-describedby": fieldDescription,
  "aria-invalid": fieldInvalid,
  "aria-required": fieldRequired,
  chainId = 1,
  requireEnsResolution = false,
  recipientOnly = false,
  onAddressChange,
  onValueChange,
  onLoadingChange,
  onError,
}: EnsAddressInputProps) {
  const {
    inputValue,
    address,
    handleInputChange,
    ensNameQuery,
    ensAddressQuery,
    ensInputName,
  } = useEnsResolution({
    initialValue: value,
    chainId,
    ...(requireEnsResolution ? { requireEnsResolution } : {}),
    ...(recipientOnly ? { recipientOnly } : {}),
  });

  const onAddressChangeEvent = useEffectEvent((addr: string) => {
    onAddressChange(addr);
  });

  const onValueChangeEvent = useEffectEvent((val: string) => {
    onValueChange?.(val);
  });

  const onLoadingChangeEvent = useEffectEvent((isLoading: boolean) => {
    onLoadingChange?.(isLoading);
  });

  const onErrorEvent = useEffectEvent((hasError: boolean) => {
    onError?.(hasError);
  });

  useEffect(() => {
    onAddressChangeEvent(address);
  }, [address]);

  useEffect(() => {
    onValueChangeEvent(inputValue);
  }, [inputValue]);

  useEffect(() => {
    const isLoading = ensNameQuery.isLoading || ensAddressQuery.isLoading;
    onLoadingChangeEvent(isLoading);
  }, [ensNameQuery.isLoading, ensAddressQuery.isLoading]);

  useEffect(() => {
    const isEnsInput = requireEnsResolution
      ? ensInputName !== undefined
      : inputValue.toLowerCase().endsWith(".eth");
    if (isEnsInput && ensAddressQuery.isError) {
      onErrorEvent(true);
    } else {
      onErrorEvent(false);
    }
  }, [inputValue, ensAddressQuery.isError, requireEnsResolution, ensInputName]);

  const fieldProps = {
    id,
    disabled,
    autoFocus,
    placeholder,
    "aria-describedby":
      [fieldDescription, ariaDescribedBy].filter(Boolean).join(" ") ||
      undefined,
    "aria-label": ariaLabel,
    "aria-invalid": ariaInvalid ?? fieldInvalid,
    "aria-required": fieldRequired,
    value: inputValue,
  };
  const fieldClassName = clsx(
    variant === "dark" ? darkInputClassName : defaultInputClassName,
    className
  );

  if (recipientOnly) {
    return (
      <textarea
        {...fieldProps}
        rows={2}
        className={clsx(
          fieldClassName,
          "tw-min-h-6 tw-min-w-0 tw-resize-none tw-break-all [field-sizing:content]"
        )}
        onChange={(e) =>
          handleInputChange(e.target.value.replace(/[\r\n]/g, ""))
        }
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
    );
  }

  return (
    <input
      {...fieldProps}
      className={fieldClassName}
      type="text"
      onChange={(e) => handleInputChange(e.target.value)}
    />
  );
}
