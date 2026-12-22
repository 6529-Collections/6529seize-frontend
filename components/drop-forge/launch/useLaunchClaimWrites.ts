import { getLaunchActionLabel } from "@/components/drop-forge/launch/launch-action-label";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import { formatInteger } from "@/i18n/format";
import { useCallback, useEffect, useEffectEvent } from "react";
import { getAddress, isAddress, parseEther } from "viem";
import type {
  useSendTransaction,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { MEMES_MANIFOLD_PROXY_ABI } from "@/abis/abis";
import type { useAuth } from "@/components/auth/Auth";
import type { RunConnectedAction } from "@/components/auth/useConnectedAction";
import {
  clampResearchTargetEditionSize,
  getErrorMessage,
  getResearchTargetEditionSizeLimit,
  parseLocalDateTimeToUnixSeconds,
  type LaunchPhaseKey,
} from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import {
  DEFAULT_PHASE_PRICE_ETH,
  getSelectedPhaseFormValues,
  runSelectedPhaseClaimAction,
} from "@/components/drop-forge/launch/launch-claim-derived-state";
import type { LaunchClaimState } from "@/components/drop-forge/launch/useLaunchClaimState";
import {
  MANIFOLD_LAZY_CLAIM_CONTRACT,
  MEMES_DEPLOYER,
  NULL_ADDRESS,
  NULL_MERKLE,
  RESEARCH_AIRDROP_ADDRESS,
} from "@/constants/constants";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import type { ManifoldClaim } from "@/hooks/useManifoldClaim";

type AuthContextValue = ReturnType<typeof useAuth>;
type ClaimWriteResult = ReturnType<typeof useWriteContract>;
type PayArtistWriteResult = ReturnType<typeof useSendTransaction>;
type WaitReceiptResult = ReturnType<typeof useWaitForTransactionReceipt>;

interface UseLaunchClaimWritesParams {
  claimId: number;
  setToast: AuthContextValue["setToast"];
  forgeMintingChain: { id: number };
  forgeMintingContract: string;
  claimWrite: ClaimWriteResult;
  payArtistWrite: PayArtistWriteResult;
  waitClaimWrite: WaitReceiptResult;
  waitPayArtistWrite: WaitReceiptResult;
  refetchOnChainClaim: () => Promise<unknown>;
  updateMintingClaimAction: (args: {
    action: string;
    completed: boolean;
  }) => Promise<void>;
  state: LaunchClaimState;
  manifoldClaim: ManifoldClaim | null | undefined;
  phaseData: Array<{
    key: Exclude<LaunchPhaseKey, "research" | "payartist">;
    root?: { merkle_root?: string | null } | null;
  }>;
  selectedPhaseConfig: {
    key: Exclude<LaunchPhaseKey, "research" | "payartist">;
    root?: { merkle_root?: string | null } | null;
  } | null;
  isInitialized: boolean;
  researchAirdropCount: number;
  payArtistAmountWei: bigint | null;
  payArtistResolvedAddressTrimmed: string;
  payArtistAddressValid: boolean;
  executeManual: (
    write: () => void,
    label?: string,
    configPhase?: string
  ) => Promise<void>;
  executePayment: (write: () => void, label?: string) => Promise<void>;
  runConnectedAction: RunConnectedAction;
}

export function useLaunchClaimWrites({
  claimId,
  setToast,
  forgeMintingChain,
  forgeMintingContract,
  claimWrite,
  payArtistWrite,
  waitClaimWrite,
  waitPayArtistWrite,
  refetchOnChainClaim,
  updateMintingClaimAction,
  state,
  manifoldClaim,
  phaseData,
  selectedPhaseConfig,
  isInitialized,
  researchAirdropCount,
  payArtistAmountWei,
  payArtistResolvedAddressTrimmed,
  payArtistAddressValid,
  executeManual,
  executePayment,
  runConnectedAction,
}: Readonly<UseLaunchClaimWritesParams>) {
  const {
    claim,
    selectedPhase,
    setSelectedPhase,
    setIsPhaseSelectionManual,
    phaseAllowlistWindows,
    setPhaseAllowlistWindows,
    phasePricesEth,
    setPhasePricesEth,
    setResearchTargetEditionSize,
    payArtistAmountEth,
    setPayArtistAmountEth,
    payArtistAddressLoading,
    payArtistAddressHasEnsError,
    setClaimTxModal,
    setPayArtistTxModal,
    handledClaimWriteSuccessTxHashRef,
    handledClaimWriteErrorTxHashRef,
    handledPayArtistWriteSuccessTxHashRef,
    handledPayArtistWriteErrorTxHashRef,
    pendingMintingClaimActionRef,
    pendingPayArtistMintingClaimActionRef,
  } = state;
  const locale = useBrowserLocale();
  const runManual = useCallback(
    async (
      write: () => void,
      actionLabel: string,
      category: string = actionLabel,
      configPhase?: LaunchPhaseKey
    ) => {
      try {
        if (configPhase) await executeManual(write, category, configPhase);
        else await executeManual(write, category);
      } catch (error) {
        pendingMintingClaimActionRef.current = null;
        setClaimTxModal((prev) => ({
          status: "error",
          message: getErrorMessage(
            error,
            t(locale, "dropForge.feedback.submissionFailed")
          ),
          actionLabel,
          airdrop: prev?.airdrop,
        }));
      }
    },
    [locale, executeManual, pendingMintingClaimActionRef, setClaimTxModal]
  );

  const showError = useCallback(
    (message: string) => setToast({ message, type: "error" }),
    [setToast]
  );

  const runClaimWriteForPhase = useCallback(
    ({
      phaseKey,
      forceAction,
    }: {
      phaseKey: LaunchPhaseKey;
      forceAction?: "initialize" | "update";
    }) => {
      if (!claim) {
        showError(t(locale, "dropForge.feedback.notLoaded"));
        return;
      }
      if (claim.edition_size == null || claim.edition_size <= 0) {
        showError(t(locale, "dropForge.feedback.missingEdition"));
        return;
      }
      if (!claim.metadata_location) {
        showError(t(locale, "dropForge.feedback.missingMetadata"));
        return;
      }

      const phase = phaseData.find((item) => item.key === phaseKey);
      if (!phase) {
        showError(t(locale, "dropForge.feedback.missingPhase"));
        return;
      }

      const startInput = phaseAllowlistWindows[phaseKey]?.start ?? "";
      const endInput = phaseAllowlistWindows[phaseKey]?.end ?? "";
      const startDate = parseLocalDateTimeToUnixSeconds(startInput);
      const endDate = parseLocalDateTimeToUnixSeconds(endInput);
      if (startDate == null || endDate == null) {
        showError(t(locale, "dropForge.feedback.invalidDates"));
        return;
      }
      if (endDate <= startDate) {
        showError(t(locale, "dropForge.feedback.dateOrder"));
        return;
      }

      const merkleRoot =
        phaseKey === "publicphase"
          ? NULL_MERKLE
          : (phase.root?.merkle_root ?? null);
      if (!merkleRoot) {
        showError(t(locale, "dropForge.feedback.missingRoot"));
        return;
      }

      const action =
        forceAction ??
        (phaseKey === "phase0" && !isInitialized ? "initialize" : "update");
      const actionLabel =
        action === "initialize" ? "Initialize Claim" : "Update Claim";
      const functionName =
        action === "initialize" ? "initializeClaim" : "updateClaim";

      runConnectedAction(() => {
        const priceEth = (
          phasePricesEth[phaseKey] ?? DEFAULT_PHASE_PRICE_ETH
        ).trim();
        let cost: bigint;
        try {
          cost = parseEther(priceEth);
        } catch {
          showError(t(locale, "dropForge.feedback.invalidCost"));
          return;
        }

        const claimParameters = [
          claim.edition_size,
          0,
          startDate,
          endDate,
          2,
          merkleRoot,
          claim.metadata_location,
          cost,
          MEMES_DEPLOYER,
          NULL_ADDRESS,
          NULL_ADDRESS,
        ] as const;

        setClaimTxModal({
          status: "confirm_wallet",
          actionLabel,
        });
        pendingMintingClaimActionRef.current = null;
        void runManual(
          () =>
            claimWrite.writeContract({
              address: MANIFOLD_LAZY_CLAIM_CONTRACT as `0x${string}`,
              abi: MEMES_MANIFOLD_PROXY_ABI,
              chainId: forgeMintingChain.id,
              functionName,
              args: [forgeMintingContract, BigInt(claimId), claimParameters],
            }),
          actionLabel,
          actionLabel,
          phaseKey
        );
      });
    },
    [
      locale,
      claim,
      phaseData,
      phaseAllowlistWindows,
      phasePricesEth,
      isInitialized,
      claimWrite,
      runManual,
      forgeMintingChain.id,
      forgeMintingContract,
      claimId,
      showError,
      runConnectedAction,
    ]
  );

  const runAirdropWrite = useCallback(
    ({
      entries,
      actionLabel,
      mintingClaimAction,
      manualCategory,
    }: {
      entries: Array<Partial<PhaseAirdrop>> | null;
      actionLabel:
        | "Airdrop Artist"
        | "Airdrop Team"
        | "Airdrop Subscriptions"
        | "Airdrop to Research";
      mintingClaimAction?: string | null;
      manualCategory?: string;
    }) => {
      if (!isInitialized) {
        showError(t(locale, "dropForge.feedback.initializeFirst"));
        return;
      }

      if (!entries || entries.length === 0) {
        showError(
          t(locale, "dropForge.feedback.noRecipients", {
            action: getLaunchActionLabel(locale, actionLabel),
          })
        );
        return;
      }

      runConnectedAction(() => {
        const parsedEntries = entries
          .map((entry) => ({
            wallet: (entry.wallet ?? "").trim(),
            amount: Number(entry.amount ?? 0),
          }))
          .filter(
            (entry) =>
              isAddress(entry.wallet as `0x${string}`) &&
              Number.isFinite(entry.amount) &&
              Number.isInteger(entry.amount) &&
              entry.amount > 0
          );

        if (parsedEntries.length === 0) {
          showError(
            t(locale, "dropForge.feedback.invalidRecipients", {
              action: getLaunchActionLabel(locale, actionLabel),
            })
          );
          return;
        }

        const recipients = parsedEntries.map(
          (entry) => entry.wallet as `0x${string}`
        );
        const amounts = parsedEntries.map((entry) => BigInt(entry.amount));

        setClaimTxModal({
          status: "confirm_wallet",
          actionLabel,
          airdrop: {
            quantity: amounts
              .reduce((sum, amount) => sum + amount, 0n)
              .toString(),
            walletCount: new Set(
              recipients.map((wallet) => wallet.toLowerCase())
            ).size,
          },
        });
        pendingMintingClaimActionRef.current = mintingClaimAction ?? null;

        void runManual(
          () =>
            claimWrite.writeContract({
              address: MANIFOLD_LAZY_CLAIM_CONTRACT as `0x${string}`,
              abi: MEMES_MANIFOLD_PROXY_ABI,
              chainId: forgeMintingChain.id,
              functionName: "airdrop",
              args: [
                forgeMintingContract,
                BigInt(claimId),
                recipients,
                amounts,
              ],
            }),
          actionLabel,
          manualCategory ?? mintingClaimAction ?? actionLabel
        );
      });
    },
    [
      locale,
      isInitialized,
      showError,
      claimWrite,
      runManual,
      forgeMintingChain.id,
      forgeMintingContract,
      claimId,
      runConnectedAction,
    ]
  );
  const runResearchAirdropWrite = useCallback(
    (mintingClaimAction: string | null) => {
      if (!isInitialized) {
        showError(t(locale, "dropForge.feedback.initializeFirst"));
        return;
      }
      if (researchAirdropCount <= 0) {
        showError(t(locale, "dropForge.feedback.noResearch"));
        return;
      }

      runAirdropWrite({
        entries: [
          { wallet: RESEARCH_AIRDROP_ADDRESS, amount: researchAirdropCount },
        ],
        actionLabel: "Airdrop to Research",
        mintingClaimAction,
      });
    },
    [locale, isInitialized, researchAirdropCount, runAirdropWrite, showError]
  );
  const runPayArtistWrite = useCallback(
    (mintingClaimAction: string | null) => {
      if (payArtistAddressLoading) {
        showError(t(locale, "dropForge.feedback.waitAddress"));
        return;
      }
      if (!payArtistAmountEth.trim() || payArtistAmountWei == null) {
        showError(t(locale, "dropForge.feedback.invalidPayment"));
        return;
      }
      if (payArtistAddressHasEnsError) {
        showError(t(locale, "dropForge.feedback.resolvePayment"));
        return;
      }
      if (!payArtistResolvedAddressTrimmed) {
        showError(t(locale, "dropForge.feedback.missingAddress"));
        return;
      }
      if (!payArtistAddressValid) {
        showError(t(locale, "dropForge.feedback.invalidAddress"));
        return;
      }

      runConnectedAction(() => {
        const amountEth = payArtistAmountEth.trim();
        let amountWei: bigint;
        try {
          amountWei = parseEther(amountEth);
        } catch {
          showError(t(locale, "dropForge.feedback.invalidPayment"));
          return;
        }
        const resolvedAddress = payArtistResolvedAddressTrimmed.trim();
        if (amountWei <= 0n || !isAddress(resolvedAddress)) {
          showError(
            amountWei <= 0n
              ? t(locale, "dropForge.feedback.invalidPayment")
              : t(locale, "dropForge.feedback.invalidAddress")
          );
          return;
        }

        setPayArtistTxModal({
          status: "confirm_wallet",
          actionLabel: "Pay Artist",
        });
        pendingPayArtistMintingClaimActionRef.current =
          mintingClaimAction ?? null;
        payArtistWrite.reset();

        async function submitPayment() {
          try {
            await executePayment(() => {
              payArtistWrite.sendTransaction({
                chainId: forgeMintingChain.id,
                to: getAddress(resolvedAddress),
                value: amountWei,
              });
            }, "PAY_ARTIST");
          } catch (error) {
            pendingPayArtistMintingClaimActionRef.current = null;
            setPayArtistTxModal({
              status: "error",
              message: getErrorMessage(
                error,
                t(locale, "dropForge.feedback.submissionFailed")
              ),
              actionLabel: "Pay Artist",
            });
          }
        }
        void submitPayment();
      });
    },
    [
      locale,
      payArtistAmountEth,
      payArtistAmountWei,
      payArtistAddressLoading,
      payArtistAddressHasEnsError,
      payArtistResolvedAddressTrimmed,
      payArtistAddressValid,
      showError,
      payArtistWrite,
      forgeMintingChain.id,
      runConnectedAction,
      executePayment,
    ]
  );

  const handleSelectedPhaseChange = useCallback((value: LaunchPhaseKey) => {
    setIsPhaseSelectionManual(true);
    setSelectedPhase(value);
  }, []);

  const handleResearchTargetEditionSizeChange = useCallback(
    (value: string) => {
      const parsed = Number(value);
      const editionSizeLimit = getResearchTargetEditionSizeLimit(
        claim?.edition_size,
        manifoldClaim?.totalMax
      );
      if (
        editionSizeLimit != null &&
        Number.isFinite(parsed) &&
        parsed > editionSizeLimit
      ) {
        setResearchTargetEditionSize(editionSizeLimit);
        showError(
          t(locale, "dropForge.feedback.editionLimit", {
            limit: formatInteger(locale, editionSizeLimit),
          })
        );
        return;
      }

      setResearchTargetEditionSize(
        clampResearchTargetEditionSize(
          Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
          claim?.edition_size,
          manifoldClaim?.totalMax
        )
      );
    },
    [
      locale,
      claim?.edition_size,
      manifoldClaim?.totalMax,
      showError,
      setResearchTargetEditionSize,
    ]
  );

  const handleSelectedPhasePriceChange = useCallback(
    (value: string) => {
      if (!selectedPhase) return;
      setPhasePricesEth((prev) => ({
        ...prev,
        [selectedPhase]: value,
      }));
    },
    [selectedPhase]
  );
  const handlePayArtistAmountChange = useCallback((value: string) => {
    setPayArtistAmountEth(value);
  }, []);

  const handleSelectedPhaseStartChange = useCallback(
    (value: string) => {
      if (!selectedPhase) return;
      setPhaseAllowlistWindows((prev) => ({
        ...prev,
        [selectedPhase]: {
          start: value,
          end: prev[selectedPhase]?.end ?? "",
        },
      }));
    },
    [selectedPhase]
  );

  const handleSelectedPhaseEndChange = useCallback(
    (value: string) => {
      if (!selectedPhase) return;
      setPhaseAllowlistWindows((prev) => ({
        ...prev,
        [selectedPhase]: {
          start: prev[selectedPhase]?.start ?? "",
          end: value,
        },
      }));
    },
    [selectedPhase]
  );

  const handleSelectedPhaseAction = useCallback(() => {
    runSelectedPhaseClaimAction({
      selectedPhaseConfig,
      isInitialized,
      runClaimWriteForPhase,
    });
  }, [selectedPhaseConfig, runClaimWriteForPhase, isInitialized]);
  const {
    selectedPhasePriceValue,
    selectedPhaseWindowStartValue,
    selectedPhaseWindowEndValue,
  } = getSelectedPhaseFormValues({
    selectedPhase,
    phasePricesEth,
    phaseAllowlistWindows,
  });

  const transactionError = useEffectEvent(
    (cause: unknown, submitted: boolean) =>
      getErrorMessage(
        cause,
        submitted
          ? t(locale, "dropForge.feedback.transactionFailed")
          : t(locale, "dropForge.feedback.submissionFailed")
      )
  );

  useEffect(() => {
    if (claimWrite.error) {
      const message = transactionError(claimWrite.error, false);
      pendingMintingClaimActionRef.current = null;
      setClaimTxModal((prev) => ({
        airdrop: prev?.airdrop,
        status: "error",
        message,
        txHash: prev?.txHash,
        actionLabel: prev?.actionLabel,
      }));
    }
  }, [claimWrite.error]);

  useEffect(() => {
    if (payArtistWrite.error) {
      const message = transactionError(payArtistWrite.error, false);
      pendingPayArtistMintingClaimActionRef.current = null;
      setPayArtistTxModal((prev) => ({
        status: "error",
        message,
        txHash: prev?.txHash,
        actionLabel: prev?.actionLabel,
      }));
    }
  }, [payArtistWrite.error]);

  useEffect(() => {
    const txHash = claimWrite.data;
    if (!txHash) return;
    setClaimTxModal((prev) => ({
      airdrop: prev?.airdrop,
      status: "submitted",
      message: prev?.message,
      txHash,
      actionLabel: prev?.actionLabel,
    }));
  }, [claimWrite.data]);

  useEffect(() => {
    const txHash = payArtistWrite.data;
    if (!txHash) return;
    setPayArtistTxModal((prev) => ({
      status: "submitted",
      message: prev?.message,
      txHash,
      actionLabel: prev?.actionLabel,
    }));
  }, [payArtistWrite.data]);

  useEffect(() => {
    const txHash = claimWrite.data;
    if (!txHash || !waitClaimWrite.isSuccess) return;
    if (handledClaimWriteSuccessTxHashRef.current === txHash) return;
    handledClaimWriteSuccessTxHashRef.current = txHash;
    const pendingMintingClaimAction = pendingMintingClaimActionRef.current;
    pendingMintingClaimActionRef.current = null;
    refetchOnChainClaim().catch(() => undefined);
    setClaimTxModal((prev) => ({
      airdrop: prev?.airdrop,
      status: "success",
      txHash,
      actionLabel: prev?.actionLabel,
    }));
    if (pendingMintingClaimAction) {
      updateMintingClaimAction({
        action: pendingMintingClaimAction,
        completed: true,
      }).catch(() => undefined);
    }
  }, [
    claimWrite.data,
    waitClaimWrite.isSuccess,
    refetchOnChainClaim,
    updateMintingClaimAction,
  ]);

  useEffect(() => {
    const txHash = payArtistWrite.data;
    if (!txHash || !waitPayArtistWrite.isSuccess) return;
    if (handledPayArtistWriteSuccessTxHashRef.current === txHash) return;
    handledPayArtistWriteSuccessTxHashRef.current = txHash;
    const pendingMintingClaimAction =
      pendingPayArtistMintingClaimActionRef.current;
    pendingPayArtistMintingClaimActionRef.current = null;
    setPayArtistTxModal((prev) => ({
      status: "success",
      txHash,
      actionLabel: prev?.actionLabel,
    }));
    if (pendingMintingClaimAction) {
      updateMintingClaimAction({
        action: pendingMintingClaimAction,
        completed: true,
      }).catch(() => undefined);
    }
  }, [
    payArtistWrite.data,
    waitPayArtistWrite.isSuccess,
    updateMintingClaimAction,
  ]);

  useEffect(() => {
    const txHash = claimWrite.data;
    if (!txHash || !waitClaimWrite.error) return;
    if (handledClaimWriteErrorTxHashRef.current === txHash) return;
    const message = transactionError(waitClaimWrite.error, true);
    handledClaimWriteErrorTxHashRef.current = txHash;
    pendingMintingClaimActionRef.current = null;
    setClaimTxModal((prev) => ({
      airdrop: prev?.airdrop,
      status: "error",
      txHash,
      message,
      actionLabel: prev?.actionLabel,
    }));
  }, [claimWrite.data, waitClaimWrite.error]);

  useEffect(() => {
    const txHash = payArtistWrite.data;
    if (!txHash || !waitPayArtistWrite.error) return;
    if (handledPayArtistWriteErrorTxHashRef.current === txHash) return;
    const message = transactionError(waitPayArtistWrite.error, true);
    handledPayArtistWriteErrorTxHashRef.current = txHash;
    pendingPayArtistMintingClaimActionRef.current = null;
    setPayArtistTxModal((prev) => ({
      status: "error",
      txHash,
      message,
      actionLabel: prev?.actionLabel,
    }));
  }, [payArtistWrite.data, waitPayArtistWrite.error]);

  return {
    runClaimWriteForPhase,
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
  };
}
