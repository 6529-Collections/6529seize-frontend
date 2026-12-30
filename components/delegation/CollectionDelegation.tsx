"use client";

import { isWalletConnectionResolving } from "@/components/auth/authResolution";
import { AuthLoadingBoundary } from "@/components/auth/AuthLoadingPlaceholder";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useChainId, useEnsName } from "wagmi";

import { DELEGATION_CONTRACT } from "@/constants/constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { delegationCollectionLabel } from "./delegation-labels";
import "@/i18n/namespaces/collection-delegation";
import { t } from "@/i18n/messages";
import { DelegationCenterSection } from "@/types/enums";
import Button from "@/components/utils/button/Button";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import { CollectionDelegationLocks } from "./collection-delegation/CollectionDelegationLocks";
import { CollectionDelegationSections } from "./collection-delegation/CollectionDelegationSections";
import {
  COLLECTION_PANEL_CLASS,
  getCollectionScopeDescription,
} from "./collection-delegation/collection-delegation-helpers";
import type { SubDelegationForm } from "./collection-delegation/IncomingDelegationsTable";
import { useCollectionDelegationReads } from "./collection-delegation/useCollectionDelegationReads";
import { useCollectionLocks } from "./collection-delegation/useCollectionLocks";
import { useDelegationRevocation } from "./collection-delegation/useDelegationRevocation";
import { usePostWritePolling } from "./collection-delegation/usePostWritePolling";
import type { DelegationCollection } from "./delegation-constants";
import {
  DELEGATION_PAGE_DESCRIPTION_CLASS_NAME,
  DELEGATION_PAGE_TITLE_CLASS_NAME,
} from "./delegation-ui";
import { DelegationToast, useDelegationToast } from "./DelegationToast";
import NewAssignPrimaryAddress from "./NewAssignPrimaryAddress";
import NewConsolidationComponent from "./NewConsolidation";
import NewDelegationComponent from "./NewDelegation";
import NewSubDelegationComponent from "./NewSubDelegation";
import RevokeDelegationWithSubComponent from "./RevokeDelegationWithSub";
import UpdateDelegationComponent from "./UpdateDelegation";

interface Props {
  setSection(section: DelegationCenterSection): void;
  collection: DelegationCollection;
}

interface AccountSnapshot {
  readonly address: string | undefined;
  readonly isConnected: boolean;
}

function getSwitchToMessage(locale: SupportedLocale) {
  return t(locale, "delegation.collection.network.switch", {
    network: t(
      locale,
      DELEGATION_CONTRACT.chain_id === 1
        ? "delegation.collection.network.ethereumMainnet"
        : "delegation.collection.network.sepolia"
    ),
  });
}

export default function CollectionDelegationComponent(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const accountResolution = useSeizeConnectContext();
  const previousAccountSnapshotRef = useRef<AccountSnapshot | undefined>(
    undefined
  );
  const networkResolution = useChainId();
  const ensResolution = useEnsName({
    address: accountResolution.address as `0x${string}`,
    chainId: 1,
  });

  const [showUpdateDelegation, setShowUpdateDelegation] = useState(false);

  const [updateDelegationParams, setUpdateDelegationParams] = useState<
    { wallet: string; use_case: number; display: string } | undefined
  >();

  const [subDelegationOriginalDelegator, setSubDelegationOriginalDelegator] =
    useState<string | undefined>(undefined);
  const [showCreateNewDelegationWithSub, setShowCreateNewDelegationWithSub] =
    useState(false);
  const [
    showCreateNewSubDelegationWithSub,
    setShowCreateNewSubDelegationWithSub,
  ] = useState(false);
  const [
    showCreateNewConsolidationWithSub,
    setShowCreateNewConsolidationWithSub,
  ] = useState(false);
  const [showAssignPrimaryAddressWithSub, setShowAssignPrimaryAddressWithSub] =
    useState(false);
  const [showRevokeDelegationWithSub, setShowRevokeDelegationWithSub] =
    useState(false);

  function chainsMatch() {
    return networkResolution === DELEGATION_CONTRACT.chain_id;
  }

  // Reads are fetched once and again when the tab is shown; they only poll for
  // a short window after one of the writes below is confirmed.
  const { refetchInterval, startPostWritePolling } = usePostWritePolling();

  const delegationReads = useCollectionDelegationReads({
    address: accountResolution.address,
    isConnected: accountResolution.isConnected,
    collection: props.collection,
    refetchInterval,
  });

  const {
    toast,
    showToast,
    showDelegationToast,
    clearDelegationToast,
    setToastVisibility,
  } = useDelegationToast({ onSuccess: startPostWritePolling });

  const revocation = useDelegationRevocation({ showDelegationToast });

  const [delegationKeys, setDelegationKeys] = useState<string[]>([]);
  const [delegationKeysChanged, setDelegationKeysChanged] = useState(false);
  const [subDelegationKeys, setSubDelegationKeys] = useState<string[]>([]);
  const [subDelegationKeysChanged, setSubDelegationKeysChanged] =
    useState(false);
  const [consolidationKeys, setConsolidationKeys] = useState<string[]>([]);
  const [consolidationKeysChanged, setConsolidationKeysChanged] =
    useState(false);

  const locks = useCollectionLocks({
    address: accountResolution.address,
    isConnected: accountResolution.isConnected,
    collection: props.collection,
    refetchInterval,
    showDelegationToast,
  });

  function resetDelegationWriteResults() {
    locks.resetLockWrites();
    revocation.resetRevocationWrites();
  }

  function setCollectionToastVisibility(show: boolean) {
    setToastVisibility(show);
    if (!show) {
      resetDelegationWriteResults();
    }
  }

  function resetActionForms() {
    setShowUpdateDelegation(false);
    setUpdateDelegationParams(undefined);
    setSubDelegationOriginalDelegator(undefined);
    setShowCreateNewDelegationWithSub(false);
    setShowCreateNewSubDelegationWithSub(false);
    setShowCreateNewConsolidationWithSub(false);
    setShowAssignPrimaryAddressWithSub(false);
    setShowRevokeDelegationWithSub(false);
  }

  const reset = useEffectEvent((options?: { clearToast?: boolean }) => {
    delegationReads.refetchDelegations();

    revocation.resetRevocationState();
    resetActionForms();
    if (options?.clearToast) {
      clearDelegationToast();
    }
    locks.resetLockSelection();
    resetDelegationWriteResults();
  });

  useEffect(() => {
    const previousAccount = previousAccountSnapshotRef.current;
    const currentAccount = {
      address: accountResolution.address,
      isConnected: accountResolution.isConnected,
    };
    const accountChanged =
      previousAccount !== undefined &&
      (previousAccount.address !== currentAccount.address ||
        previousAccount.isConnected !== currentAccount.isConnected);

    previousAccountSnapshotRef.current = currentAccount;

    reset({
      clearToast: accountChanged,
    });
  }, [accountResolution.address, accountResolution.isConnected]);

  function handleEditDelegation(params: {
    wallet: string;
    use_case: number;
    display: string;
  }) {
    setUpdateDelegationParams(params);
    setShowUpdateDelegation(true);
    window.scrollTo(0, 0);
  }

  function handleShowSubForm(form: SubDelegationForm) {
    if (form === "delegation") {
      setShowCreateNewDelegationWithSub(true);
    } else if (form === "subDelegation") {
      setShowCreateNewSubDelegationWithSub(true);
    } else if (form === "consolidation") {
      setShowCreateNewConsolidationWithSub(true);
    } else if (form === "primaryAddress") {
      setShowAssignPrimaryAddressWithSub(true);
    } else {
      setShowRevokeDelegationWithSub(true);
    }
    window.scrollTo(0, 0);
  }

  return (
    <div className="tw-w-full">
      <div className="tw-w-full">
        <button
          type="button"
          className="tw-group tw-mb-5 tw-inline-flex tw-min-h-10 tw-items-center tw-gap-2 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-1 tw-py-2 tw-text-sm tw-font-medium tw-text-iron-300 tw-transition-colors hover:tw-text-white focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
          onClick={() => props.setSection(DelegationCenterSection.CENTER)}
        >
          <ArrowLeftIcon
            aria-hidden="true"
            className="tw-size-5 tw-flex-none"
          />
          <span>{t(locale, "delegation.collection.navigation.back")}</span>
        </button>
        <header className="tw-mb-8 tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] tw-pb-8">
          <div className="tw-flex tw-items-start tw-gap-4 sm:tw-gap-5">
            <span className="tw-relative tw-size-14 tw-flex-none tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.08] tw-bg-iron-900 sm:tw-size-16">
              <Image
                unoptimized
                className="tw-object-cover"
                loading="eager"
                priority
                fill
                sizes="(min-width: 640px) 64px, 56px"
                src={props.collection.preview}
                alt=""
                aria-hidden="true"
              />
            </span>
            <div className="tw-min-w-0">
              <h1 className={DELEGATION_PAGE_TITLE_CLASS_NAME}>
                {delegationCollectionLabel(locale, props.collection.title)}
              </h1>
              <p
                className={`${DELEGATION_PAGE_DESCRIPTION_CLASS_NAME} tw-mt-1 sm:tw-mt-2`}
              >
                {getCollectionScopeDescription(props.collection, locale)}
              </p>
            </div>
          </div>
        </header>
        {!showUpdateDelegation &&
          !showCreateNewDelegationWithSub &&
          !showCreateNewSubDelegationWithSub &&
          !showCreateNewConsolidationWithSub &&
          !showAssignPrimaryAddressWithSub &&
          !showRevokeDelegationWithSub && (
            <AuthLoadingBoundary
              loading={isWalletConnectionResolving(accountResolution)}
            >
              {!accountResolution.isConnected ? (
                <section
                  className={COLLECTION_PANEL_CLASS}
                  aria-labelledby="collection-connect-heading"
                >
                  <h2
                    id="collection-connect-heading"
                    className="tw-mb-2 tw-mt-0 tw-text-xl tw-font-semibold tw-text-white"
                  >
                    {t(locale, "delegation.collection.connect.title", {
                      collection: delegationCollectionLabel(
                        locale,
                        props.collection.title
                      ),
                    })}
                  </h2>
                  <p className="tw-mb-5 tw-mt-0 tw-text-base tw-leading-6 tw-text-iron-300">
                    {t(locale, "delegation.collection.connect.description")}
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={() => {
                      accountResolution.seizeConnect();
                    }}
                  >
                    {t(locale, "delegation.collection.connect.button")}
                  </Button>
                </section>
              ) : (
                <>
                  <CollectionDelegationSections
                    collection={props.collection}
                    reads={delegationReads}
                    revocation={revocation}
                    chainsMatch={chainsMatch}
                    getSwitchToMessage={() => getSwitchToMessage(locale)}
                    showDelegationToast={showDelegationToast}
                    onEditDelegation={handleEditDelegation}
                    subDelegationOriginalDelegator={
                      subDelegationOriginalDelegator
                    }
                    onSetOriginalDelegator={setSubDelegationOriginalDelegator}
                    onShowSubForm={handleShowSubForm}
                    disclosureState={{
                      delegationKeys,
                      setDelegationKeys,
                      delegationKeysChanged,
                      setDelegationKeysChanged,
                      subDelegationKeys,
                      setSubDelegationKeys,
                      subDelegationKeysChanged,
                      setSubDelegationKeysChanged,
                      consolidationKeys,
                      setConsolidationKeys,
                      consolidationKeysChanged,
                      setConsolidationKeysChanged,
                    }}
                  />
                  <CollectionDelegationLocks
                    collection={props.collection}
                    locks={locks}
                    chainsMatch={chainsMatch}
                    getSwitchToMessage={() => getSwitchToMessage(locale)}
                    showDelegationToast={showDelegationToast}
                  />
                </>
              )}
            </AuthLoadingBoundary>
          )}
        {showUpdateDelegation &&
          updateDelegationParams &&
          accountResolution.address && (
            <UpdateDelegationComponent
              collection={props.collection}
              address={accountResolution.address}
              delegation={updateDelegationParams}
              ens={ensResolution.data}
              showAddMore={true}
              showCancel={true}
              onHide={() => {
                setShowUpdateDelegation(false);
              }}
              onSetToast={showDelegationToast}
            />
          )}
        {showCreateNewDelegationWithSub && subDelegationOriginalDelegator && (
          <NewDelegationComponent
            subdelegation={{
              originalDelegator: subDelegationOriginalDelegator,
              collection: props.collection,
            }}
            address={accountResolution.address as string}
            ens={ensResolution.data}
            onHide={() => {
              setShowCreateNewDelegationWithSub(false);
              setSubDelegationOriginalDelegator(undefined);
            }}
            onSetToast={showDelegationToast}
          />
        )}
        {showCreateNewSubDelegationWithSub &&
          subDelegationOriginalDelegator && (
            <NewSubDelegationComponent
              subdelegation={{
                originalDelegator: subDelegationOriginalDelegator,
                collection: props.collection,
              }}
              address={accountResolution.address as string}
              ens={ensResolution.data}
              onHide={() => {
                setShowCreateNewSubDelegationWithSub(false);
                setSubDelegationOriginalDelegator(undefined);
              }}
              onSetToast={showDelegationToast}
            />
          )}
        {showCreateNewConsolidationWithSub &&
          subDelegationOriginalDelegator && (
            <NewConsolidationComponent
              subdelegation={{
                originalDelegator: subDelegationOriginalDelegator,
                collection: props.collection,
              }}
              address={accountResolution.address as string}
              ens={ensResolution.data}
              onHide={() => {
                setShowCreateNewConsolidationWithSub(false);
                setSubDelegationOriginalDelegator(undefined);
              }}
              onSetToast={showDelegationToast}
            />
          )}

        {showAssignPrimaryAddressWithSub && subDelegationOriginalDelegator && (
          <NewAssignPrimaryAddress
            subdelegation={{
              originalDelegator: subDelegationOriginalDelegator,
              collection: props.collection,
            }}
            address={accountResolution.address as string}
            ens={ensResolution.data}
            onHide={() => {
              setShowAssignPrimaryAddressWithSub(false);
              setSubDelegationOriginalDelegator(undefined);
            }}
            onSetToast={showDelegationToast}
          />
        )}

        {showRevokeDelegationWithSub &&
          subDelegationOriginalDelegator &&
          accountResolution.address && (
            <RevokeDelegationWithSubComponent
              originalDelegator={subDelegationOriginalDelegator}
              collection={props.collection}
              address={accountResolution.address}
              ens={ensResolution.data}
              showAddMore={true}
              onHide={() => {
                setShowRevokeDelegationWithSub(false);
                setSubDelegationOriginalDelegator(undefined);
              }}
              onSetToast={showDelegationToast}
            />
          )}
      </div>
      {toast && (
        <DelegationToast
          toast={toast}
          showToast={showToast}
          setShowToast={setCollectionToastVisibility}
        />
      )}
    </div>
  );
}
