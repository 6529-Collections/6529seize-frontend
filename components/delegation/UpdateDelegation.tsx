"use client";
import "@/i18n/namespaces/delegation-forms";
import "@/i18n/namespaces/profile-display";

import {
  delegationUseCaseLabel,
  delegationCollectionLabel,
} from "./delegation-labels";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useEnsResolution } from "@/hooks/useEnsResolution";
import { useState } from "react";
import { useEnsName } from "wagmi";

import { DELEGATION_ABI } from "@/abis/abis";
import { DELEGATION_CONTRACT, NEVER_DATE } from "@/constants/constants";
import { isValidEthAddress } from "@/helpers/Helpers";
import type { DelegationCollection } from "./delegation-constants";
import {
  CONSOLIDATION_USE_CASE,
  SUB_DELEGATION_USE_CASE,
} from "./delegation-constants";
import {
  EMPTY_DELEGATION_EXPIRY,
  getDelegationExpiryError,
} from "./delegation-expiry";
import {
  getGasError,
  type DelegationWriteSettledHandler,
} from "./delegation-shared";
import type { DelegationToastState } from "./DelegationToast";
import {
  DelegationAddressDisabledInput,
  DelegationExpiryCalendar,
  DelegationFormField,
  DelegationFormInput,
  DelegationFormLabel,
  DelegationFormRow,
  DelegationFormShell,
  DelegationRadio,
  DelegationSubmitGroups,
  DelegationTokenSelection,
} from "./DelegationFormParts";

interface Props {
  address: string;
  delegation: { wallet: string; use_case: number; display: string };
  ens: string | null | undefined;
  collection: DelegationCollection;
  showCancel: boolean;
  showAddMore: boolean;
  onHide(): void;
  onSetToast(toast: DelegationToastState): void;
}

export default function UpdateDelegationComponent(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const delegatorLabel = t(locale, "delegation.register.delegator.label");
  const isDelegation = ![
    CONSOLIDATION_USE_CASE.use_case,
    SUB_DELEGATION_USE_CASE.use_case,
  ].includes(props.delegation.use_case);

  const [showExpiryCalendar, setShowExpiryCalendar] = useState(false);
  const [showTokensInput, setShowTokensInput] = useState(false);

  const [delegationExpiry, setDelegationExpiry] = useState(
    EMPTY_DELEGATION_EXPIRY
  );
  const [delegationToken, setDelegationToken] = useState<number | undefined>(
    undefined
  );

  const {
    inputValue: delegationToInput,
    address: delegationToAddress,
    handleInputChange: handleDelegationInputChange,
  } = useEnsResolution({ chainId: 1, requireEnsResolution: true });

  const [gasError, setGasError] = useState<string>();
  const handleWriteSettled: DelegationWriteSettledHandler = (_data, error) => {
    setGasError(error ? getGasError(error) : undefined);
  };

  const previousDelegationEns = useEnsName({
    address: props.delegation.wallet as `0x${string}`,
    chainId: 1,
  });

  const contractWriteDelegationConfigParams = {
    address: DELEGATION_CONTRACT.contract,
    abi: DELEGATION_ABI,
    chainId: DELEGATION_CONTRACT.chain_id,
    args: [
      props.collection.contract,
      props.delegation.wallet,
      delegationToAddress,
      isDelegation && showExpiryCalendar && delegationExpiry.expiresAt !== null
        ? delegationExpiry.expiresAt
        : NEVER_DATE,
      props.delegation.use_case,
      !(isDelegation && showTokensInput),
      isDelegation && showTokensInput ? delegationToken : 0,
    ],
    functionName:
      validate().length === 0 ? "updateDelegationAddress" : undefined,
  };

  function validate(submittedAtMs?: number) {
    const newErrors: string[] = [];
    if (!delegationToAddress || !isValidEthAddress(delegationToAddress)) {
      newErrors.push(t(locale, "delegationForms.error.newAddress"));
    }
    const expiryError = showExpiryCalendar
      ? getDelegationExpiryError(
          locale,
          delegationExpiry.expiresAt,
          submittedAtMs
        )
      : null;
    if (expiryError) {
      newErrors.push(expiryError);
    }
    if (showTokensInput && !delegationToken) {
      newErrors.push(t(locale, "delegation.register.error.tokenId"));
    }

    return newErrors;
  }

  let title = t(locale, "delegationForms.update.delegation");
  if (props.delegation.use_case === CONSOLIDATION_USE_CASE.use_case) {
    title = t(locale, "delegationForms.update.consolidation");
  } else if (props.delegation.use_case === SUB_DELEGATION_USE_CASE.use_case) {
    title = t(locale, "delegationForms.update.manager");
  }

  return (
    <DelegationFormShell
      title={title}
      description={t(
        locale,
        "profileDisplay.descriptionReplaceDelegateDetails"
      )}
      closeTitle={t(locale, "profileDisplay.actionUpdate")}
      showClose={props.showCancel}
      onHide={props.onHide}
    >
      <form>
        <DelegationFormRow>
          <DelegationFormLabel
            title={delegatorLabel}
            tooltip={t(locale, "profileDisplay.labelOriginalDelegator")}
            span={4}
          />
          <DelegationFormField span={8}>
            <DelegationAddressDisabledInput
              address={props.address}
              ens={props.ens}
              label={delegatorLabel}
            />
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationFormRow>
          <DelegationFormLabel
            title={t(locale, "profileDisplay.labelCollection")}
            tooltip={t(
              locale,
              "profileDisplay.labelCollectionAddressForDelegation"
            )}
            span={4}
          />
          <DelegationFormField span={8}>
            <DelegationFormInput
              aria-label={t(locale, "profileDisplay.labelCollection")}
              type="text"
              value={delegationCollectionLabel(
                locale,
                props.collection.display
              )}
              disabled
            />
          </DelegationFormField>
        </DelegationFormRow>
        {isDelegation && (
          <DelegationFormRow>
            <DelegationFormLabel
              title={t(locale, "profileDisplay.labelUseCase")}
              tooltip={t(locale, "profileDisplay.labelDelegationUseCase")}
              span={4}
            />
            <DelegationFormField span={8}>
              <DelegationFormInput
                aria-label={t(locale, "profileDisplay.labelUseCase")}
                type="text"
                value={t(locale, "delegation.register.useCase.option", {
                  number: props.delegation.use_case,
                  name: delegationUseCaseLabel(locale, props.delegation),
                })}
                disabled
              />
            </DelegationFormField>
          </DelegationFormRow>
        )}
        <DelegationFormRow>
          <DelegationFormLabel
            title={t(locale, "profileDisplay.labelCurrentDelegateAddress")}
            tooltip={t(locale, "profileDisplay.labelCurrentDelegateToAddress")}
            span={4}
          />
          <DelegationFormField span={8}>
            <DelegationFormInput
              aria-label={t(
                locale,
                "profileDisplay.labelCurrentDelegateAddress"
              )}
              type="text"
              value={
                previousDelegationEns.data
                  ? `${previousDelegationEns.data} - ${props.delegation.wallet}`
                  : props.delegation.wallet
              }
              disabled
            />
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationFormRow>
          <DelegationFormLabel
            title={t(locale, "profileDisplay.labelNewDelegateAddress")}
            tooltip={t(locale, "profileDisplay.labelNewDelegateToAddress")}
            span={4}
          />
          <DelegationFormField span={8}>
            <DelegationFormInput
              aria-label={t(locale, "profileDisplay.labelNewDelegateAddress")}
              placeholder={t(locale, "delegationForms.update.placeholder")}
              type="text"
              value={delegationToInput}
              onChange={(e) => {
                handleDelegationInputChange(e.target.value);
                setGasError(undefined);
              }}
            />
          </DelegationFormField>
        </DelegationFormRow>
        {isDelegation && (
          <DelegationFormRow>
            <DelegationFormLabel
              title={t(locale, "profileDisplay.labelExpiryDate")}
              tooltip={t(
                locale,
                "profileDisplay.labelExpiryDateForDelegationOptional"
              )}
              span={4}
            />
            <DelegationFormField span={8}>
              <DelegationRadio
                checked={!showExpiryCalendar}
                label={t(locale, "profileDisplay.valueNever")}
                name="expiryRadio"
                onChange={() => setShowExpiryCalendar(false)}
              />
              <DelegationRadio
                checked={showExpiryCalendar}
                label={t(locale, "profileDisplay.actionSelectDate")}
                disabled={
                  props.delegation.use_case === 16 ||
                  props.delegation.use_case === 99
                }
                name="expiryRadio"
                onChange={() => setShowExpiryCalendar(true)}
              />
              {showExpiryCalendar && (
                <DelegationExpiryCalendar
                  value={delegationExpiry}
                  onChange={setDelegationExpiry}
                />
              )}
            </DelegationFormField>
          </DelegationFormRow>
        )}
        {isDelegation && (
          <DelegationFormRow>
            <DelegationFormLabel
              title={t(locale, "profileDisplay.labelTokens")}
              tooltip={t(
                locale,
                "profileDisplay.labelTokensInvolvedInDelegationOptional"
              )}
              span={4}
            />
            <DelegationFormField span={8}>
              <DelegationRadio
                checked={!showTokensInput}
                label={t(locale, "profileDisplay.valueAll")}
                name="tokenIdRadio"
                onChange={() => setShowTokensInput(false)}
              />
              <DelegationRadio
                checked={showTokensInput}
                disabled={
                  props.delegation.use_case === 16 ||
                  props.delegation.use_case === 99
                }
                label={t(locale, "profileDisplay.actionSelectTokenId")}
                name="tokenIdRadio"
                onChange={() => setShowTokensInput(true)}
              />
              {showTokensInput && (
                <DelegationTokenSelection
                  setDelegationToken={setDelegationToken}
                />
              )}
            </DelegationFormField>
          </DelegationFormRow>
        )}
        <DelegationSubmitGroups
          title={t(locale, "profileDisplay.statusUpdatingDelegation")}
          writeParams={contractWriteDelegationConfigParams}
          showCancel={props.showCancel}
          gasError={gasError}
          onWriteSettled={handleWriteSettled}
          validate={validate}
          onHide={props.onHide}
          onSetToast={props.onSetToast}
        />
      </form>
    </DelegationFormShell>
  );
}
