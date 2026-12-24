"use client";

import { rememberReplacement } from "./airdrop-reservation";
import { useQuery } from "@tanstack/react-query";
import { ApiMemesAirdropPolicy } from "@/generated/models/ApiMemesAirdropPolicy";
import {
  getNetworkMuseumAirdrop,
  getMemesMintingClaimActions,
} from "@/services/api/memes-minting-claims-api";
import {
  AirdropReservations,
  useAirdropReservations,
} from "./useAirdropReservations";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import { useDropForgeManualWrite } from "@/hooks/useDropForgeManualWrite";
import { withLocalManualSubmission } from "./DropForgeInlineStatus";
import DropForgeAutomationStatus from "@/components/drop-forge/launch/DropForgeAutomationStatus";
import { useCallback, useRef, useState } from "react";
import type { Hash } from "viem";
import {
  useSendTransaction,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import {
  getConnectedActionFingerprint,
  useConnectedAction,
} from "@/components/auth/useConnectedAction";
import { useDropForgeMintingConfig } from "@/components/drop-forge/drop-forge-config";
import ClaimTransactionModal from "@/components/drop-forge/launch/ClaimTransactionModal";
import {
  DropForgeLaunchClaimPageView,
  DropForgeLaunchClaimPermissionFallbackView,
} from "@/components/drop-forge/launch/DropForgeLaunchClaimPageClient.view";
import { useDropForgeManifoldClaim } from "@/hooks/useDropForgeManifoldClaim";
import { useDropForgeSettings } from "@/hooks/useDropForgeSettings";
import { useDropForgePermissions } from "@/hooks/useDropForgePermissions";
import { useLaunchClaimDataEffects } from "@/components/drop-forge/launch/useLaunchClaimDataEffects";
import { useLaunchClaimModalActions } from "@/components/drop-forge/launch/useLaunchClaimModalActions";
import { useLaunchClaimState } from "@/components/drop-forge/launch/useLaunchClaimState";
import { useLaunchClaimViewModel } from "@/components/drop-forge/launch/useLaunchClaimViewModel";
import { useLaunchClaimWrites } from "@/components/drop-forge/launch/useLaunchClaimWrites";

interface DropForgeLaunchClaimPageClientProps {
  claimId: number;
}

export default function DropForgeLaunchClaimPageClient({
  claimId,
}: Readonly<DropForgeLaunchClaimPageClientProps>) {
  const locale = useBrowserLocale();
  const pageTitle = t(locale, "dropForge.feedback.launchClaim", {
    id: claimId,
  });
  const { requestAuth, setToast } = useAuth();
  const { contract: forgeMintingContract, chain: forgeMintingChain } =
    useDropForgeMintingConfig();
  const {
    hasWallet,
    permissionsLoading,
    canAccessLaunchPage,
    canManageClaimActions,
  } = useDropForgePermissions();
  const claimWrite = useWriteContract();
  const payArtistWrite = useSendTransaction();
  const repricedClaimTransaction = useRef<{
    original: Hash;
    replacement: Hash;
  } | null>(null);
  const waitClaimWrite = useWaitForTransactionReceipt({
    chainId: forgeMintingChain.id,
    confirmations: 1,
    hash: claimWrite.data,
    onReplaced: ({ reason, replacedTransaction, transactionReceipt }) => {
      if (
        claimWrite.variables?.functionName === "airdrop" &&
        (reason === "repriced" || reason === "cancelled")
      ) {
        rememberReplacement(
          replacedTransaction.hash,
          transactionReceipt.transactionHash
        );
        reservations.refresh();
      }
      repricedClaimTransaction.current =
        reason === "repriced"
          ? {
              original: replacedTransaction.hash,
              replacement: transactionReceipt.transactionHash,
            }
          : null;
    },
  });
  const waitPayArtistWrite = useWaitForTransactionReceipt({
    chainId: forgeMintingChain.id,
    confirmations: 1,
    hash: payArtistWrite.data,
  });
  const [onChainClaimSpinnerVisible, setOnChainClaimSpinnerVisible] =
    useState(false);
  const {
    claim: manifoldClaim,
    isFetching: onChainClaimFetching,
    refetch: refetchOnChainClaim,
  } = useDropForgeManifoldClaim(claimId);
  const launchClaimState = useLaunchClaimState(claimId);
  const { setMintingClaimActions } = launchClaimState;
  const refreshManualView = useCallback(() => {
    void refetchOnChainClaim().catch(() => undefined);
    if (canManageClaimActions) {
      void getMemesMintingClaimActions(claimId, forgeMintingContract)
        .then(setMintingClaimActions)
        .catch(() => undefined);
    }
  }, [
    refetchOnChainClaim,
    canManageClaimActions,
    forgeMintingContract,
    claimId,
    setMintingClaimActions,
  ]);
  const {
    claim,
    rootsLoading,
    rootsError,
    loading,
    error,
    activeMediaTab,
    setActiveMediaTab,
    selectedPhase,
    artistAirdrops,
    teamAirdrops,
    phase0AirdropsLoading,
    phase0AirdropsError,
    mintingClaimActionPending,
    mintStat,
    mintStatLoading,
    mintStatError,
    payArtistAmountEth,
    payArtistAddressInput,
    setPayArtistResolvedAddress,
    payArtistAddressLoading,
    setPayArtistAddressLoading,
    setPayArtistAddressHasEnsError,
  } = launchClaimState;
  const {
    showErrorToast,
    shouldShowPermissionFallback,
    isInitialized,
    hasPublishedMetadata,
    missingRequiredInfo,
    researchTargetEditionSizeLimit,
    primaryStatus,
    hasImage,
    hasAnimation,
    animationMimeType,
    activeMediaTypeLabel,
    safeClaimExternalUrl,
  } = useLaunchClaimDataEffects({
    claimId,
    forgeMintingContract,
    requestAuth,
    setToast,
    hasWallet,
    permissionsLoading,
    canAccessLaunchPage,
    isClaimsAdmin: canManageClaimActions,
    manifoldClaim,
    onChainClaimFetching,
    state: launchClaimState,
  });

  const needsMuseum =
    hasWallet &&
    canAccessLaunchPage &&
    selectedPhase === "phase0" &&
    claim?.claim_id === claimId &&
    claim.airdrop_policy === ApiMemesAirdropPolicy.NetworkMuseum;
  const museum = useQuery({
    queryKey: [
      "forge-museum-allocation",
      forgeMintingChain.id,
      forgeMintingContract,
      claimId,
    ],
    enabled: needsMuseum,
    queryFn: () => getNetworkMuseumAirdrop(forgeMintingContract, claimId),
    retry: false,
  });
  const museumAirdrop =
    needsMuseum && !museum.isError ? museum.data : undefined;
  const { data: automationSettings } = useDropForgeSettings();
  const automaticLaunchEnabled =
    automationSettings?.automation_enabled === true &&
    automationSettings.contract.toLowerCase() ===
      forgeMintingContract.toLowerCase();

  const {
    coordinateManualWrites,
    automationLaunch,
    artistAirdropSummary,
    teamAirdropSummary,
    subscriptionAirdropSections,
    mintingClaimActionsByName,
    headerStatus,
    mintTimeline,
    phaseData,
    selectedPhaseConfig,
    isMetadataOnlyUpdateMode,
    selectedPhaseActionLabel,
    claimWritePending,
    payArtistWritePending,
    launchActionPending,
    selectedPhaseDiffs,
    changedFieldBoxClassName,
    changedFieldBoxLabelClassName,
    selectedPhaseActionDisabled,
    isPublicPhaseSelected,
    showPhase0AirdropSections,
    claimTxModalClosable,
    payArtistTxModalClosable,
    totalMinted,
    cappedResearchTargetEditionSize,
    researchAirdropCount,
    payArtistAmountWei,
    payArtistResolvedAddressTrimmed,
    payArtistAddressMissing,
    payArtistAddressValid,
    payArtistAddressError,
  } = useLaunchClaimViewModel({
    claimId,
    automaticLaunchEnabled,
    state: launchClaimState,
    manifoldClaim,
    primaryStatus,
    hasPublishedMetadata,
    isInitialized,
    missingRequiredInfo,
    claimWrite,
    waitClaimWrite,
    payArtistWrite,
    waitPayArtistWrite,
  });
  // Keep this superset aligned with every value used to build a connected
  // Drop Forge write so a changed input cancels rather than resumes the action.
  const connectedActionContextFingerprint = getConnectedActionFingerprint([
    claimId,
    forgeMintingChain.id,
    forgeMintingContract,
    isInitialized,
    claim?.edition_size,
    claim?.metadata_location,
    manifoldClaim?.totalMax,
    manifoldClaim?.walletMax,
    manifoldClaim?.startDate,
    manifoldClaim?.endDate,
    manifoldClaim?.storageProtocol,
    manifoldClaim?.merkleRoot,
    manifoldClaim?.costWei,
    manifoldClaim?.paymentReceiver,
    manifoldClaim?.erc20,
    manifoldClaim?.signingAddress,
    phaseData.map((phase) => [phase.key, phase.root?.merkle_root ?? null]),
    launchClaimState.phaseAllowlistWindows,
    launchClaimState.phasePricesEth,
    selectedPhase,
    artistAirdrops,
    teamAirdrops,
    museumAirdrop,
    launchClaimState.subscriptionAirdropsByPhase,
    researchAirdropCount,
    payArtistAmountEth,
    payArtistAmountWei,
    payArtistAddressLoading,
    launchClaimState.payArtistAddressHasEnsError,
    payArtistResolvedAddressTrimmed,
    payArtistAddressValid,
  ]);
  const reservations = useAirdropReservations({
    contract: forgeMintingContract,
    chainId: forgeMintingChain.id,
    claim: claimId,
    fingerprint: connectedActionContextFingerprint,
    enabled: canAccessLaunchPage && !!claim,
  });
  const coordinateWrites = coordinateManualWrites || automaticLaunchEnabled;
  const {
    execute: executeManual,
    submitted: manualSubmission,
    recording,
  } = useDropForgeManualWrite(
    forgeMintingContract,
    claimId,
    claimWrite.data,
    claimWrite.error,
    {
      fingerprint: connectedActionContextFingerprint,
      coordinate: coordinateWrites,
    }
  );
  const { execute: executePayment, recording: paymentRecording } =
    useDropForgeManualWrite(
      forgeMintingContract,
      claimId,
      payArtistWrite.data,
      payArtistWrite.error,
      {
        fingerprint: connectedActionContextFingerprint,
        storageSuffix: "payment",
        coordinate: coordinateWrites,
      }
    );
  const runConnectedAction = useConnectedAction({
    contextFingerprint: connectedActionContextFingerprint,
    onContextChanged: () =>
      setToast({
        message: t(locale, "dropForge.feedback.transactionChanged"),
        type: "error",
      }),
    switchToConnectedAccount: true,
  });

  const {
    runMetadataLocationOnlyUpdate,
    updateMintingClaimAction,
    handleMintingClaimActionToggle,
    activeTxModal,
    closeActiveTxModal,
    mintingClaimActionViewState,
  } = useLaunchClaimModalActions({
    claimId,
    requestAuth,
    setToast,
    hasWallet,
    canAccessLaunchPage,
    isClaimsAdmin: canManageClaimActions,
    isInitialized,
    manifoldClaim,
    claimWrite,
    forgeMintingChain,
    forgeMintingContract,
    mintingClaimActionsByName,
    mintingClaimActionPending,
    claimTxModalClosable,
    payArtistTxModalClosable,
    onChainClaimFetching,
    onChainClaimSpinnerVisible,
    setOnChainClaimSpinnerVisible,
    showErrorToast,
    runConnectedAction,
    executeManual,
    state: launchClaimState,
  });

  const {
    museumReceipt,
    runAirdropWrite,
    runResearchAirdropWrite,
    runPayArtistWrite,
    handleSelectedPhaseChange,
    handleResearchTargetEditionSizeChange,
    handleSelectedPhasePriceChange,
    handlePayArtistAmountChange,
    handleSelectedPhaseStartChange,
    handleSelectedPhaseEndChange,
    handleSelectedPhaseAction,
    selectedPhasePriceValue,
    selectedPhaseWindowStartValue,
    selectedPhaseWindowEndValue,
  } = useLaunchClaimWrites({
    claimId,
    setToast,
    forgeMintingChain,
    forgeMintingContract,
    claimWrite,
    payArtistWrite,
    waitClaimWrite,
    repricedClaimTransaction,
    waitPayArtistWrite,
    refetchOnChainClaim,
    updateMintingClaimAction,
    state: launchClaimState,
    manifoldClaim,
    phaseData,
    selectedPhaseConfig,
    isInitialized,
    researchAirdropCount,
    payArtistAmountWei,
    payArtistResolvedAddressTrimmed,
    payArtistAddressValid,
    runConnectedAction,
    executeManual,
    executeAirdrop: reservations.execute,
    executePayment,
  });

  if (shouldShowPermissionFallback) {
    return (
      <DropForgeLaunchClaimPermissionFallbackView
        pageTitle={pageTitle}
        permissionsLoading={permissionsLoading}
        hasWallet={hasWallet}
        canAccessLaunchPage={canAccessLaunchPage}
      />
    );
  }

  return (
    <AirdropReservations.Provider value={reservations.value}>
      <DropForgeLaunchClaimPageView
        pageTitle={pageTitle}
        craftHref={`/drop-forge/craft/${claimId}`}
        showAutoLaunch={coordinateManualWrites}
        automationStatus={
          coordinateManualWrites ? (
            <DropForgeAutomationStatus
              key={claimId}
              claimId={claimId}
              onConfirmedWork={refreshManualView}
              recording={
                [recording, paymentRecording].find((item) => item?.failed) ??
                recording ??
                paymentRecording
              }
            />
          ) : null
        }
        automationLaunch={withLocalManualSubmission(
          automationLaunch,
          manualSubmission
        )}
        loading={loading}
        error={error}
        rootsError={rootsError}
        claim={claim}
        claimId={claimId}
        mintTimeline={mintTimeline}
        headerStatus={headerStatus}
        primaryStatus={primaryStatus}
        hasImage={hasImage}
        hasAnimation={hasAnimation}
        activeMediaTab={activeMediaTab}
        setActiveMediaTab={setActiveMediaTab}
        animationMimeType={animationMimeType}
        activeMediaTypeLabel={activeMediaTypeLabel}
        safeClaimExternalUrl={safeClaimExternalUrl}
        isInitialized={isInitialized}
        onChainClaimSpinnerVisible={onChainClaimSpinnerVisible}
        manifoldClaim={manifoldClaim ?? null}
        hasPublishedMetadata={hasPublishedMetadata}
        isMetadataOnlyUpdateMode={isMetadataOnlyUpdateMode}
        claimWritePending={claimWritePending}
        runMetadataLocationOnlyUpdate={runMetadataLocationOnlyUpdate}
        selectedPhase={selectedPhase}
        onSelectedPhaseChange={handleSelectedPhaseChange}
        totalMinted={totalMinted}
        researchTargetEditionSize={cappedResearchTargetEditionSize}
        researchTargetEditionSizeMax={researchTargetEditionSizeLimit}
        onResearchTargetEditionSizeChange={
          handleResearchTargetEditionSizeChange
        }
        researchAirdropCount={researchAirdropCount}
        runResearchAirdropWrite={runResearchAirdropWrite}
        mintStat={mintStat}
        mintStatLoading={mintStatLoading}
        mintStatError={mintStatError}
        payArtistAmountEth={payArtistAmountEth}
        onPayArtistAmountChange={handlePayArtistAmountChange}
        payArtistAddressInput={payArtistAddressInput}
        payArtistAddressLoading={payArtistAddressLoading}
        payArtistAddressMissing={payArtistAddressMissing}
        payArtistAddressError={payArtistAddressError}
        onPayArtistResolvedAddressChange={setPayArtistResolvedAddress}
        onPayArtistAddressLoadingChange={setPayArtistAddressLoading}
        onPayArtistAddressEnsErrorChange={setPayArtistAddressHasEnsError}
        payArtistActionDisabled={
          launchActionPending ||
          mintingClaimActionPending !== null ||
          mintStatLoading ||
          !!mintStatError ||
          payArtistAddressLoading ||
          !payArtistAddressValid ||
          payArtistAmountWei == null
        }
        payArtistWritePending={payArtistWritePending}
        runPayArtistWrite={runPayArtistWrite}
        selectedPhaseDiffs={selectedPhaseDiffs}
        changedFieldBoxClassName={changedFieldBoxClassName}
        changedFieldBoxLabelClassName={changedFieldBoxLabelClassName}
        selectedPhasePriceValue={selectedPhasePriceValue}
        onSelectedPhasePriceChange={handleSelectedPhasePriceChange}
        isPublicPhaseSelected={isPublicPhaseSelected}
        rootsLoading={rootsLoading}
        selectedPhaseConfig={selectedPhaseConfig}
        selectedPhaseWindowStartValue={selectedPhaseWindowStartValue}
        selectedPhaseWindowEndValue={selectedPhaseWindowEndValue}
        onSelectedPhaseStartChange={handleSelectedPhaseStartChange}
        onSelectedPhaseEndChange={handleSelectedPhaseEndChange}
        selectedPhaseActionDisabled={selectedPhaseActionDisabled}
        onSelectedPhaseAction={handleSelectedPhaseAction}
        selectedPhaseActionLabel={selectedPhaseActionLabel}
        showPhase0AirdropSections={showPhase0AirdropSections}
        museumAirdrop={museumAirdrop}
        museumLoading={needsMuseum && museum.isPending}
        phase0AirdropsError={
          phase0AirdropsError ??
          (needsMuseum && museum.isError ? museum.error.message : null)
        }
        phase0AirdropsLoading={phase0AirdropsLoading}
        artistAirdropSummary={artistAirdropSummary}
        teamAirdropSummary={teamAirdropSummary}
        artistAirdrops={artistAirdrops}
        teamAirdrops={teamAirdrops}
        runAirdropWrite={runAirdropWrite}
        subscriptionAirdropSections={subscriptionAirdropSections}
        museumReceipt={museumReceipt}
        mintingClaimActionsByName={
          mintingClaimActionViewState.mintingClaimActionsByName
        }
        mintingClaimActionPending={
          mintingClaimActionViewState.mintingClaimActionPending
        }
        onMintingClaimActionToggle={handleMintingClaimActionToggle}
      />
      <ClaimTransactionModal
        state={activeTxModal}
        chain={forgeMintingChain}
        onClose={closeActiveTxModal}
        showAirdropSummary={coordinateWrites}
      />
    </AirdropReservations.Provider>
  );
}
