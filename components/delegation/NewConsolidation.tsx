"use client";
import "@/i18n/namespaces/profile-display";

import { DELEGATION_ABI } from "@/abis/abis";
import { useConsolidationPolicy } from "@/hooks/useConsolidationPolicy";
import { DELEGATION_CONTRACT, NEVER_DATE } from "@/constants/constants";
import { isValidEthAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/delegation-forms";
import { t } from "@/i18n/messages";
import { DelegationCenterSection } from "@/types/enums";
import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Link from "next/link";
import { useState } from "react";
import type { DelegationCollection } from "./delegation-constants";
import { CONSOLIDATION_USE_CASE } from "./delegation-constants";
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
  DelegationFormLabel,
  DelegationFormOriginalDelegatorFormGroup,
  DelegationFormRow,
  DelegationFormShell,
  DelegationSubmitGroups,
} from "./DelegationFormParts";
import { DELEGATION_INLINE_LINK_CLASS_NAME } from "./delegation-ui";

interface Props {
  address: string;
  subdelegation?:
    | {
        originalDelegator: string;
        collection: DelegationCollection;
      }
    | undefined;
  ens: string | null | undefined;
  onHide(): void;
  onSetToast(toast: DelegationToastState): void;
}

/**
 * Renders the consolidation registration form with reciprocal-wallet guidance
 * for direct registrations and the existing manager registration flow.
 */
export default function NewConsolidationComponent(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const addressLabel = props.subdelegation
    ? t(locale, "delegation.register.manager.label")
    : t(locale, "delegation.register.delegator.label");
  const { limits } = useConsolidationPolicy();
  const [newDelegationCollection, setNewDelegationCollection] =
    useState<string>("0");

  const [newDelegationToAddress, setNewDelegationToAddress] = useState("");

  const [gasError, setGasError] = useState<string>();
  const handleWriteSettled: DelegationWriteSettledHandler = (_data, error) => {
    setGasError(error ? getGasError(error) : undefined);
  };

  const contractWriteDelegationConfigParams = props.subdelegation
    ? {
        address: DELEGATION_CONTRACT.contract,
        abi: DELEGATION_ABI,
        chainId: DELEGATION_CONTRACT.chain_id,
        args: [
          props.subdelegation.originalDelegator,
          newDelegationCollection,
          newDelegationToAddress,
          NEVER_DATE,
          CONSOLIDATION_USE_CASE.use_case,
          true,
          0,
        ],
        functionName:
          validate().length === 0
            ? "registerDelegationAddressUsingSubDelegation"
            : undefined,
      }
    : {
        address: DELEGATION_CONTRACT.contract,
        abi: DELEGATION_ABI,
        chainId: DELEGATION_CONTRACT.chain_id,
        args: [
          newDelegationCollection,
          newDelegationToAddress,
          NEVER_DATE,
          CONSOLIDATION_USE_CASE.use_case,
          true,
          0,
        ],
        functionName:
          validate().length === 0 ? "registerDelegationAddress" : undefined,
      };

  /** Returns validation errors for a missing collection or invalid target wallet. */
  function validate() {
    const newErrors: string[] = [];
    if (!newDelegationCollection || newDelegationCollection === "0") {
      newErrors.push(t(locale, "delegation.register.error.collection"));
    }
    if (!newDelegationToAddress || !isValidEthAddress(newDelegationToAddress)) {
      newErrors.push(t(locale, "delegation.register.error.address"));
    } else if (
      (props.subdelegation &&
        newDelegationToAddress.toUpperCase() ===
          props.subdelegation.originalDelegator.toUpperCase()) ||
      (!props.subdelegation &&
        newDelegationToAddress.toUpperCase() === props.address.toUpperCase())
    ) {
      newErrors.push(t(locale, "delegation.register.error.ownWallet"));
    }

    return newErrors;
  }

  return (
    <DelegationFormShell
      title={t(
        locale,
        props.subdelegation
          ? "delegationForms.consolidation.asManager"
          : "profileDisplay.actionRegisterConsolidation"
      )}
      description={t(locale, "profileDisplay.helpRegisterOwnershipLink")}
      closeTitle={t(locale, "profileDisplay.NewConsolidation.consolidation")}
      onHide={props.onHide}
    >
      {!props.subdelegation && (
        <div className="tw-mb-6 tw-rounded-lg tw-bg-iron-950 tw-p-4">
          <h3 className="tw-mb-2 tw-mt-0 tw-text-sm tw-font-semibold tw-text-iron-100">
            {t(locale, "delegation.consolidation.instructions.title")}
          </h3>
          {limits && (
            <p className="tw-mb-2 tw-text-sm tw-leading-6 tw-text-iron-300">
              {t(locale, "delegation.consolidation.instructions.steps", {
                limit: formatInteger(locale, limits.maxWallets),
              })}
            </p>
          )}
          <p className="tw-mb-2 tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "delegation.consolidation.instructions.publicLink")}
          </p>
          <Link
            href={`/safe-collecting/${DelegationCenterSection.BUILD_CONSOLIDATION}`}
            className={`${DELEGATION_INLINE_LINK_CLASS_NAME} tw-text-sm tw-leading-6`}
          >
            {t(locale, "delegation.consolidation.instructions.guided")}
          </Link>
        </div>
      )}
      <form>
        {props.subdelegation && (
          <DelegationFormOriginalDelegatorFormGroup
            subdelegation={props.subdelegation}
          />
        )}
        <DelegationFormRow>
          <DelegationFormLabel
            title={addressLabel}
            tooltip={t(
              locale,
              props.subdelegation
                ? "delegationForms.consolidation.execute"
                : "delegationForms.consolidation.register"
            )}
          />
          <DelegationFormField>
            <DelegationAddressDisabledInput
              address={props.address}
              ens={props.ens}
              label={addressLabel}
            />
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationFormCollectionFormGroup
          collection={newDelegationCollection}
          setCollection={setNewDelegationCollection}
          subdelegation={props.subdelegation}
          consolidation
        />
        <DelegationFormDelegateAddressFormGroup
          setAddress={setNewDelegationToAddress}
          title={t(locale, "delegationForms.consolidation.with")}
          tooltip={t(locale, "profileDisplay.actionConsolidateWithAddress")}
        />
        <DelegationFormRow>
          <div className="tw-flex tw-items-center tw-rounded-lg tw-bg-iron-950 tw-p-3 tw-text-sm tw-leading-6 tw-text-iron-300 sm:tw-col-span-12">
            {t(locale, "delegationForms.consolidation.note", {
              collection: t(locale, "delegationForms.anyCollection"),
            })}
            <Link
              href={`/safe-collecting/faq/register-consolidation`}
              aria-label={t(locale, "delegationForms.consolidation.learn")}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FontAwesomeIcon
                className="hover:tw-text-primary-200 tw-ml-2 tw-h-4 tw-w-4 tw-text-primary-300 tw-transition-colors"
                icon={faInfoCircle}
              ></FontAwesomeIcon>
            </Link>
          </div>
        </DelegationFormRow>
        <DelegationSubmitGroups
          title={t(locale, "profileDisplay.statusRegisteringConsolidation")}
          writeParams={contractWriteDelegationConfigParams}
          showCancel={true}
          gasError={gasError}
          onWriteSettled={handleWriteSettled}
          validate={validate}
          onHide={props.onHide}
          onSetToast={props.onSetToast}
          submitBtnLabel={t(
            locale,
            "profileDisplay.actionRegisterConsolidation"
          )}
        />
      </form>
    </DelegationFormShell>
  );
}
