"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";

import VerifiedEnsAddressInput from "@/components/utils/input/ens-address/VerifiedEnsAddressInput";
import React, { useCallback, useId, useState } from "react";
import { TraitWrapper } from "../../traits/TraitWrapper";
import type { PaymentInfo } from "../types/OperationalData";
import FormSection from "../ui/FormSection";
import MetadataLengthHint from "../ui/MetadataLengthHint";
import { validateStrictAddress } from "../utils/addressValidation";
import type { MetadataValueLengthStatus } from "../utils/submissionMetadata";

interface PaymentConfigProps {
  readonly paymentInfo: PaymentInfo;
  readonly onPaymentInfoChange: (paymentInfo: PaymentInfo) => void;
  readonly paymentInfoLengthStatus?: MetadataValueLengthStatus | undefined;
}

const PaymentConfig: React.FC<PaymentConfigProps> = ({
  paymentInfo,
  onPaymentInfoChange,
  paymentInfoLengthStatus,
}) => {
  const locale = useBrowserLocale();
  const payeeHint = useId();
  const [isLoading, setIsLoading] = useState(false);
  const [hasEnsError, setHasEnsError] = useState(false);

  const getAddressError = (address: string): string | null => {
    if (hasEnsError) return t(locale, "waves.artSubmission.payment.ensError");
    if (!address) return null;
    return validateStrictAddress(address)
      ? null
      : t(locale, "waves.artSubmission.payment.invalidAddress");
  };

  const handleAddressChange = useCallback(
    (resolvedAddress: string) => {
      onPaymentInfoChange({ ...paymentInfo, payment_address: resolvedAddress });
    },
    [paymentInfo, onPaymentInfoChange]
  );

  const handleDesignatedPayeeToggle = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const checked = e.target.checked;
      onPaymentInfoChange({
        ...paymentInfo,
        has_designated_payee: checked,
        designated_payee_name: checked ? paymentInfo.designated_payee_name : "",
      });
    },
    [paymentInfo, onPaymentInfoChange]
  );

  const handleDesignatedPayeeNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onPaymentInfoChange({
        ...paymentInfo,
        designated_payee_name: e.target.value,
      });
    },
    [paymentInfo, onPaymentInfoChange]
  );

  const address = paymentInfo.payment_address;
  const hasDesignatedPayee = paymentInfo.has_designated_payee;
  const designatedPayeeName = paymentInfo.designated_payee_name;
  const addressError = getAddressError(address);
  const isAddressValid = !!address && !addressError && !isLoading;

  const designatedPayeeNameError =
    hasDesignatedPayee && !designatedPayeeName.trim()
      ? t(locale, "waves.artSubmission.payment.nameRequired")
      : null;

  return (
    <FormSection
      title={t(locale, "waves.artSubmission.payment.heading")}
      contentClassName="-tw-mt-3"
    >
      <p className="tw-mb-5 tw-text-[13px] tw-text-iron-400">
        {t(locale, "waves.artSubmission.payment.proceedsHint")}
      </p>
      <MetadataLengthHint
        status={paymentInfoLengthStatus}
        className="tw-mb-4"
      />

      <div className="tw-mb-5">
        <label className="tw-group tw-flex tw-w-fit tw-max-w-full tw-cursor-pointer tw-items-start tw-gap-3">
          <input
            type="checkbox"
            checked={hasDesignatedPayee}
            onChange={handleDesignatedPayeeToggle}
            aria-describedby={payeeHint}
            className="tw-form-checkbox tw-mt-0.5 tw-h-4 tw-w-4 tw-flex-shrink-0 tw-cursor-pointer tw-rounded tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-800 tw-text-primary-400 focus:tw-ring-primary-400 focus:tw-ring-offset-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
          />
          <span className="tw-text-[13px] tw-text-iron-400">
            <span className="tw-font-medium tw-text-iron-200 tw-transition-colors desktop-hover:group-hover:tw-text-white">
              {t(locale, "waves.artSubmission.payment.payee")}
            </span>
            <span
              id={payeeHint}
              aria-hidden="true"
              className="tw-ml-1 tw-text-iron-400"
            >
              — {t(locale, "waves.artSubmission.payment.thirdPartyNotice")}
            </span>
          </span>
        </label>
      </div>

      {hasDesignatedPayee && (
        <TraitWrapper
          label={t(locale, "waves.artSubmission.payment.payeeName")}
          id="designated-payee-name"
          error={designatedPayeeNameError}
          isFieldFilled={!!designatedPayeeName.trim()}
          showRequiredMarker={true}
          className="tw-pb-8"
        >
          <input
            type="text"
            value={designatedPayeeName}
            onChange={handleDesignatedPayeeNameChange}
            placeholder={t(
              locale,
              "waves.artSubmission.payment.enterPayeeName"
            )}
            autoFocus
            className={`tw-form-input tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-4 tw-py-3 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus:tw-bg-iron-900 focus:tw-text-iron-100 sm:tw-text-sm ${
              designatedPayeeNameError ? "tw-ring-red" : "tw-ring-iron-700"
            } focus:tw-ring-primary-400`}
          />
        </TraitWrapper>
      )}

      <TraitWrapper
        label={
          hasDesignatedPayee
            ? t(locale, "waves.artSubmission.payment.thirdPartyAddress")
            : t(locale, "waves.artSubmission.payment.paymentAddress")
        }
        id="payment-address"
        error={addressError}
        isFieldFilled={isAddressValid}
        showRequiredMarker={true}
        labelTone="muted"
        className="tw-pb-0"
      >
        <VerifiedEnsAddressInput
          variant="dark"
          value={address}
          placeholder={t(locale, "waves.artSubmission.payment.addressHint")}
          onAddressChange={handleAddressChange}
          onLoadingChange={setIsLoading}
          onError={setHasEnsError}
          className={`tw-form-input tw-w-full tw-truncate tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pl-4 tw-pr-11 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus:tw-bg-iron-900 focus:tw-text-iron-100 sm:tw-text-sm ${
            addressError ? "tw-ring-red" : "tw-ring-iron-700"
          } focus:tw-ring-primary-400`}
        />
      </TraitWrapper>
    </FormSection>
  );
};

export default React.memo(PaymentConfig);
