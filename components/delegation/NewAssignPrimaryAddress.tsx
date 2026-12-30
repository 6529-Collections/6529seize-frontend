"use client";
import "@/i18n/namespaces/profile-display";

import "@/i18n/namespaces/delegation-forms";
import "@/i18n/namespaces/collection-delegation";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import AuthLoadingPlaceholder from "@/components/auth/AuthLoadingPlaceholder";
import { useContext, useEffect, useState } from "react";

import { DELEGATION_ABI } from "@/abis/abis";
import { AuthContext } from "@/components/auth/Auth";
import DotLoader from "@/components/dotLoader/DotLoader";
import {
  DELEGATION_ALL_ADDRESS,
  DELEGATION_CONTRACT,
  NEVER_DATE,
} from "@/constants/constants";
import { areEqualAddresses, isValidEthAddress } from "@/helpers/Helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import type { DelegationCollection } from "./delegation-constants";
import { PRIMARY_ADDRESS_USE_CASE } from "./delegation-constants";
import {
  getGasError,
  type DelegationWriteSettledHandler,
} from "./delegation-shared";
import type { DelegationToastState } from "./DelegationToast";
import {
  DelegationAddressDisabledInput,
  DelegationFormField,
  DelegationFormLabel,
  DelegationFormOptionsFormGroup,
  DelegationFormOriginalDelegatorFormGroup,
  DelegationFormRow,
  DelegationFormShell,
  DelegationSubmitGroups,
} from "./DelegationFormParts";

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
  new_primary_address_query?: string | undefined;
  setNewPrimaryAddressQuery?(query: string): void;
  onSetToast(toast: DelegationToastState): void;
}

export default function NewAssignPrimaryAddress(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const {
    address,
    subdelegation,
    ens,
    onHide,
    new_primary_address_query: primaryAddressQuery,
    setNewPrimaryAddressQuery,
    onSetToast,
  } = props;
  const addressLabel = subdelegation
    ? t(locale, "delegation.register.manager.label")
    : t(locale, "delegation.register.delegator.label");
  const { connectedProfile, fetchingProfile } = useContext(AuthContext);

  const [selectedToAddress, setSelectedToAddress] = useState<string>("");
  const [addressOptions, setAddressOptions] = useState<string[]>([]);

  const [gasError, setGasError] = useState<string>();
  const handleWriteSettled: DelegationWriteSettledHandler = (_data, error) => {
    setGasError(error ? getGasError(error) : undefined);
  };

  const contractWriteDelegationConfigParams = subdelegation
    ? {
        address: DELEGATION_CONTRACT.contract,
        abi: DELEGATION_ABI,
        chainId: DELEGATION_CONTRACT.chain_id,
        args: [
          subdelegation.originalDelegator,
          DELEGATION_ALL_ADDRESS,
          selectedToAddress,
          NEVER_DATE,
          PRIMARY_ADDRESS_USE_CASE.use_case,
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
          DELEGATION_ALL_ADDRESS,
          selectedToAddress,
          NEVER_DATE,
          PRIMARY_ADDRESS_USE_CASE.use_case,
          true,
          0,
        ],
        functionName:
          validate().length === 0 ? "registerDelegationAddress" : undefined,
      };

  function validate() {
    const newErrors: string[] = [];
    if (!selectedToAddress || !isValidEthAddress(selectedToAddress)) {
      newErrors.push(t(locale, "delegation.register.error.address"));
    } else if (
      (subdelegation &&
        areEqualAddresses(
          selectedToAddress,
          subdelegation.originalDelegator
        )) ||
      (!subdelegation && areEqualAddresses(selectedToAddress, address))
    ) {
      newErrors.push(t(locale, "delegation.register.error.ownWallet"));
    }

    return newErrors;
  }

  const { isFetching: isFetchingTdhAddress, data: tdhAddress } = useQuery({
    queryKey: [
      "primary-address",
      connectedProfile?.primary_wallet,
      subdelegation?.originalDelegator,
    ],
    queryFn: async () => {
      const addressPath =
        subdelegation?.originalDelegator ?? connectedProfile?.primary_wallet;
      return await commonApiFetch<{
        consolidation_key: string;
        address: string;
        ens: string;
      }>({
        endpoint: `profiles/${addressPath}/primary-address/tdh-address`,
      });
    },
    enabled: !!connectedProfile?.primary_wallet,
  });

  // An address preset selects the listed option itself, so the field shows
  // the address that will be written even when the link's letter case differs.
  const newPrimaryAddressQuery =
    tdhAddress?.consolidation_key
      .split("-")
      .find((candidate) => areEqualAddresses(candidate, primaryAddressQuery)) ??
    primaryAddressQuery;

  useEffect(() => {
    if (tdhAddress) {
      const addresses = tdhAddress.consolidation_key.split("-");
      setAddressOptions(addresses);
      if (
        newPrimaryAddressQuery &&
        addresses.some((candidate) =>
          areEqualAddresses(candidate, newPrimaryAddressQuery)
        )
      ) {
        setSelectedToAddress(newPrimaryAddressQuery);
      } else {
        const newTo = addresses.length === 1 ? addresses[0] : "";
        setSelectedToAddress(newTo!);
        setNewPrimaryAddressQuery?.(newTo!);
      }
    }
  }, [tdhAddress, newPrimaryAddressQuery, setNewPrimaryAddressQuery]);

  function printForm() {
    return (
      <form>
        {subdelegation && (
          <DelegationFormOriginalDelegatorFormGroup
            subdelegation={subdelegation}
          />
        )}
        <DelegationFormRow>
          <DelegationFormLabel
            title={addressLabel}
            tooltip={t(
              locale,
              subdelegation
                ? "delegationForms.primary.execute"
                : "delegationForms.primary.register"
            )}
          />
          <DelegationFormField>
            <DelegationAddressDisabledInput
              address={address}
              ens={ens}
              label={addressLabel}
            />
          </DelegationFormField>
        </DelegationFormRow>
        <DelegationFormOptionsFormGroup
          title={t(locale, "profileDisplay.primaryAddress")}
          tooltip={t(locale, "delegationForms.primary.tooltip")}
          options={addressOptions}
          selected={selectedToAddress}
          setSelected={setSelectedToAddress}
        />
        <DelegationSubmitGroups
          title={t(locale, "delegationForms.primary.progress")}
          writeParams={contractWriteDelegationConfigParams}
          showCancel={true}
          gasError={gasError}
          onWriteSettled={handleWriteSettled}
          validate={validate}
          onHide={onHide}
          onSetToast={onSetToast}
          submitBtnLabel={t(
            locale,
            "delegation.collection.incoming.assignPrimary"
          )}
        />
      </form>
    );
  }

  function isValidConsolidation() {
    if (!tdhAddress) return false;
    return tdhAddress.consolidation_key.split("-").length > 1;
  }

  function printContent() {
    if (!connectedProfile) return null;
    if (isFetchingTdhAddress) {
      return (
        <div className="tw-flex tw-min-h-24 tw-items-center tw-justify-center">
          <DotLoader />
        </div>
      );
    } else if (!isValidConsolidation()) {
      return (
        <div className="tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/40 tw-bg-amber-400/10 tw-p-4 tw-text-base tw-font-semibold tw-text-amber-200">
          {t(locale, "delegationForms.primary.required")}
        </div>
      );
    } else {
      return printForm();
    }
  }

  return (
    <DelegationFormShell
      title={t(
        locale,
        subdelegation
          ? "delegationForms.primary.asManager"
          : "delegation.collection.incoming.assignPrimary"
      )}
      description={t(locale, "profileDisplay.helpChoosePrimaryWallet")}
      closeTitle={t(locale, "profileDisplay.primaryAddress")}
      onHide={onHide}
    >
      {fetchingProfile ? (
        <AuthLoadingPlaceholder />
      ) : (
        !connectedProfile && (
          <div className="tw-rounded-lg tw-bg-iron-950 tw-p-4 tw-text-base tw-font-semibold tw-text-white">
            {t(locale, "profileDisplay.actionConnectWalletToContinue")}
          </div>
        )
      )}
      {printContent()}
    </DelegationFormShell>
  );
}
