"use client";
import "@/i18n/namespaces/delegation-forms";
import "@/i18n/namespaces/profile-display";

import { delegationUseCaseLabel } from "./delegation-labels";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useState } from "react";
import { useEnsName } from "wagmi";

import { DELEGATION_ABI } from "@/abis/abis";
import { DELEGATION_CONTRACT } from "@/constants/constants";
import { isValidEthAddress } from "@/helpers/Helpers";
import type { DelegationCollection } from "./delegation-constants";
import { ALL_USE_CASES } from "./delegation-constants";
import {
  getGasError,
  type DelegationWriteSettledHandler,
} from "./delegation-shared";
import type { DelegationToastState } from "./DelegationToast";
import {
  DelegationAddressDisabledInput,
  DelegationFormField,
  DelegationFormCollectionFormGroup,
  DelegationFormDelegateAddressFormGroup,
  DelegationFormInput,
  DelegationFormLabel,
  DelegationFormRow,
  DelegationFormSelect,
  DelegationFormShell,
  DelegationSubmitGroups,
} from "./DelegationFormParts";

interface Props {
  address: string;
  ens: string | null | undefined;
  originalDelegator: string;
  collection: DelegationCollection;
  showAddMore: boolean;
  onHide(): void;
  onSetToast(toast: DelegationToastState): void;
}

export default function RevokeDelegationWithSubComponent(
  props: Readonly<Props>
) {
  const locale = useBrowserLocale();
  const managerLabel = t(locale, "delegation.register.manager.label");
  const [newDelegationCollection, setNewDelegationCollection] =
    useState<string>("0");
  const [newDelegationUseCase, setNewDelegationUseCase] = useState<number>(0);
  const selectedUseCase = ALL_USE_CASES.find(
    (item) => item.use_case === newDelegationUseCase
  );

  const [newDelegationToAddress, setNewDelegationToAddress] = useState("");

  const orignalDelegatorEnsResolution = useEnsName({
    address: props.originalDelegator as `0x${string}`,
    chainId: 1,
  });

  const [gasError, setGasError] = useState<string>();
  const handleWriteSettled: DelegationWriteSettledHandler = (_data, error) => {
    setGasError(error ? getGasError(error) : undefined);
  };

  const contractWriteDelegationConfigParams = {
    address: DELEGATION_CONTRACT.contract,
    abi: DELEGATION_ABI,
    chainId: DELEGATION_CONTRACT.chain_id,
    args: [
      props.originalDelegator,
      newDelegationCollection,
      newDelegationToAddress,
      newDelegationUseCase,
    ],
    functionName:
      validate().length === 0
        ? "revokeDelegationAddressUsingSubdelegation"
        : undefined,
  };

  function clearErrors() {
    setGasError(undefined);
  }

  function validate() {
    const newErrors: string[] = [];
    if (!props.originalDelegator || props.originalDelegator === "") {
      newErrors.push(t(locale, "delegationForms.error.delegator"));
    }
    if (!newDelegationCollection || newDelegationCollection === "0") {
      newErrors.push(t(locale, "delegation.register.error.collection"));
    }
    if (!newDelegationUseCase) {
      newErrors.push(t(locale, "delegation.register.error.useCase"));
    }
    if (!newDelegationToAddress || !isValidEthAddress(newDelegationToAddress)) {
      newErrors.push(t(locale, "delegation.register.error.address"));
    }

    return newErrors;
  }

  return (
    <DelegationFormShell
      title={t(locale, "profileDisplay.actionRevokeAsDelegationManager")}
      description={t(locale, "profileDisplay.actionRemoveDelegationRecord")}
      closeTitle={t(locale, "profileDisplay.revocation")}
      onHide={props.onHide}
    >
      <form>
        <DelegationFormRow>
          <DelegationFormLabel
            title={t(locale, "profileDisplay.labelOriginalDelegator")}
            tooltip={t(locale, "delegationForms.revoke.delegator")}
          />
          <DelegationFormField>
            <DelegationFormInput
              aria-label={t(locale, "profileDisplay.labelOriginalDelegator")}
              type="text"
              value={
                orignalDelegatorEnsResolution.data
                  ? `${orignalDelegatorEnsResolution.data} - ${props.originalDelegator}`
                  : `${props.originalDelegator}`
              }
              disabled
            />
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationFormRow>
          <DelegationFormLabel
            title={managerLabel}
            tooltip={t(
              locale,
              "profileDisplay.labelAddressExecutingRevocation"
            )}
          />
          <DelegationFormField>
            <DelegationAddressDisabledInput
              address={props.address}
              ens={props.ens}
              label={managerLabel}
            />
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationFormCollectionFormGroup
          collection={newDelegationCollection}
          setCollection={setNewDelegationCollection}
          subdelegation={{
            originalDelegator: props.originalDelegator,
            collection: props.collection,
          }}
        />
        <DelegationFormDelegateAddressFormGroup
          setAddress={setNewDelegationToAddress}
          title={t(locale, "profileDisplay.labelRevokeAddress")}
          tooltip={t(locale, "profileDisplay.actionRevokeWalletAddress")}
        />
        <DelegationFormRow>
          <DelegationFormLabel
            title={t(locale, "profileDisplay.labelUseCase")}
            tooltip={t(locale, "profileDisplay.labelDelegationUseCase")}
          />
          <DelegationFormField>
            <DelegationFormSelect
              aria-label={t(locale, "profileDisplay.labelUseCase")}
              value={newDelegationUseCase}
              onChange={(e) => {
                const i = parseInt(e.target.value);
                setNewDelegationUseCase(i);
                clearErrors();
              }}
            >
              <option value={0} disabled>
                {t(locale, "delegation.register.useCase.placeholder")}
              </option>
              {ALL_USE_CASES.map((uc) => (
                <option
                  key={`revoke-delegation-select-use-case-${uc.use_case}`}
                  value={uc.use_case}
                >
                  {t(locale, "delegation.register.useCase.option", {
                    number: uc.use_case,
                    name: delegationUseCaseLabel(locale, uc),
                  })}
                </option>
              ))}
            </DelegationFormSelect>
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationSubmitGroups
          title={t(locale, "delegationForms.revoke.progress", {
            number: newDelegationUseCase,
            name: selectedUseCase
              ? delegationUseCaseLabel(locale, selectedUseCase)
              : "",
          })}
          writeParams={contractWriteDelegationConfigParams}
          showCancel={true}
          gasError={gasError}
          onWriteSettled={handleWriteSettled}
          isDestructive
          validate={validate}
          onHide={props.onHide}
          onSetToast={props.onSetToast}
          submitBtnLabel={t(locale, "profileDisplay.actionRevoke")}
        />
      </form>
    </DelegationFormShell>
  );
}
