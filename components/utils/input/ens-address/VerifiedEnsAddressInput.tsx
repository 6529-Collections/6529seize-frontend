"use client";

import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { getAddress, isAddress } from "viem";
import EnsAddressInput from "@/components/utils/input/ens-address/EnsAddressInput";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/ens-address-input";

type VerifiedEnsAddressInputProps = Omit<
  ComponentProps<typeof EnsAddressInput>,
  "requireEnsResolution"
> & {
  renderField?: (input: ReactNode) => ReactNode;
};

/**
 * An address input for payouts and distributions. An ENS name is resolved
 * forward, a pasted "label - 0x..." never vouches for its address, and the
 * address that will be used is always shown in full (checksummed).
 */
export default function VerifiedEnsAddressInput(
  props: Readonly<VerifiedEnsAddressInputProps>
) {
  const {
    ariaDescribedBy,
    onAddressChange,
    onValueChange,
    onLoadingChange,
    onError,
    recipientOnly = false,
    renderField,
    ...inputProps
  } = props;
  const locale = useBrowserLocale();
  const noteId = useId();
  const NoteElement = recipientOnly ? "output" : "p";
  const [inputValue, setInputValue] = useState(props.value ?? "");
  const [address, setAddress] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  let note: ReactNode = null;
  if (!isLoading && isAddress(address, { strict: false })) {
    const checksummed = getAddress(address);
    if (!recipientOnly) {
      note = tRich(locale, "ensAddressInput.addressUsed", {
        address: (
          <bdi key={checksummed} dir="ltr">
            {checksummed}
          </bdi>
        ),
      });
    } else if (inputValue.trim().toLowerCase() !== checksummed.toLowerCase()) {
      note = tRich(locale, "ensAddressInput.resolvesTo", {
        address: (
          <span
            key={checksummed}
            dir="ltr"
            className="tw-block tw-font-mono tw-text-iron-200"
          >
            {checksummed}
          </span>
        ),
      });
    }
  } else if (!isLoading && !hasError && !address && inputValue.trim()) {
    note = t(locale, "ensAddressInput.noAddressUsed");
  }

  const input = (
    <EnsAddressInput
      {...inputProps}
      requireEnsResolution
      recipientOnly={recipientOnly}
      ariaDescribedBy={
        note === null
          ? ariaDescribedBy
          : [ariaDescribedBy, noteId].filter(Boolean).join(" ")
      }
      onAddressChange={(next) => {
        setAddress(next);
        onAddressChange(next);
      }}
      onValueChange={(next) => {
        setInputValue(next);
        onValueChange?.(next);
      }}
      onLoadingChange={(next) => {
        setIsLoading(next);
        onLoadingChange?.(next);
      }}
      onError={(next) => {
        setHasError(next);
        onError?.(next);
      }}
    />
  );

  return (
    <>
      {renderField ? renderField(input) : input}
      {(recipientOnly || note !== null) && (
        <NoteElement
          id={noteId}
          className={
            note === null
              ? "tw-sr-only"
              : "tw-mb-0 tw-mt-1.5 tw-block tw-break-all tw-text-xs tw-leading-5 tw-text-iron-400"
          }
        >
          {note}
        </NoteElement>
      )}
    </>
  );
}
