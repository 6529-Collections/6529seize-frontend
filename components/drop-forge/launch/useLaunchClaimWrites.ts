import {
  useCallback,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { NETWORK_MUSEUM_AIRDROP_ACTION } from "@/constants/network-museum-airdrop";
import { getAddress, isAddress, isHash, parseEther, type Hash } from "viem";
import type {
  useSendTransaction,
  UseWaitForTransactionReceiptReturnType,
  useWriteContract,
} from "wagmi";
import { MEMES_MANIFOLD_PROXY_ABI } from "@/abis/abis";
import type { useAuth } from "@/components/auth/Auth";
import type { RunConnectedAction } from "@/components/auth/useConnectedAction";
import {
  clampResearchTargetEditionSize,
  getErrorMessage,
  getResearchTargetEditionSizeLimit,
  type LaunchPhaseKey,
} from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import {
  DEFAULT_PHASE_PRICE_ETH,
  getSelectedPhaseFormValues,
  runSelectedPhaseClaimAction,
} from "@/components/drop-forge/launch/launch-claim-derived-state";
import {
  getAirdropWritePayload,
  getMuseumReceiptHash,
  getPhaseWriteConfig,
  type RepricedClaimTransaction,
} from "@/components/drop-forge/launch/launchClaimHelpers";
import type { LaunchClaimState } from "@/components/drop-forge/launch/useLaunchClaimState";
import {
  MANIFOLD_LAZY_CLAIM_CONTRACT,
  MEMES_DEPLOYER,
  NULL_ADDRESS,
  RESEARCH_AIRDROP_ADDRESS,
} from "@/constants/constants";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import type { ManifoldClaim } from "@/hooks/useManifoldClaim";

type AuthContextValue = ReturnType<typeof useAuth>;
type ClaimWriteResult = ReturnType<typeof useWriteContract>;
type PayArtistWriteResult = ReturnType<typeof useSendTransaction>;
type WaitReceiptResult = Pick<
  UseWaitForTransactionReceiptReturnType,
  "data" | "error" | "isSuccess"
>;

const FAILED_SUBMIT_TRANSACTION_MESSAGE = "Failed to submit transaction";

function subscribeToMuseumReceiptStorage(onChange: () => void) {
  globalThis.addEventListener("storage", onChange);
  return () => globalThis.removeEventListener("storage", onChange);
}

function readStoredMuseumReceipt(key: string): Hash | null {
  try {
    const hash = globalThis.localStorage.getItem(key);
    return hash && isHash(hash) ? hash : null;
  } catch {
    return null;
  }
}

function storeMuseumReceipt(key: string, hash: Hash) {
  try {
    globalThis.localStorage.setItem(key, hash);
  } catch {
    // The verified receipt remains available on the current page.
  }
}

interface UseLaunchClaimWritesParams {
  claimId: number;
  setToast: AuthContextValue["setToast"];
  forgeMintingChain: { id: number };
  forgeMintingContract: string;
  claimWrite: ClaimWriteResult;
  payArtistWrite: PayArtistWriteResult;
  waitClaimWrite: WaitReceiptResult;
  repricedClaimTransaction: RefObject<RepricedClaimTransaction | null>;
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
  repricedClaimTransaction,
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
  const claimReceipt = waitClaimWrite.data;
  const claimWriteReverted = claimReceipt?.status === "reverted";
  const museumClaim = `${forgeMintingChain.id}:${forgeMintingContract}:${claimId}`;
  const museumReceiptStorageKey = `drop-forge:museum-receipt:${museumClaim}`;
  const storedMuseumHash = useSyncExternalStore(
    subscribeToMuseumReceiptStorage,
    () => readStoredMuseumReceipt(museumReceiptStorageKey),
    () => null
  );
  const {
    confirmedMuseumReceipt,
    setConfirmedMuseumReceipt,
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
          message: getErrorMessage(error, "Failed to submit transaction"),
          actionLabel,
          airdrop: prev?.airdrop,
        }));
      }
    },
    [executeManual, pendingMintingClaimActionRef, setClaimTxModal]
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
        setToast({
          message: "Claim details are not loaded yet.",
          type: "error",
        });
        return;
      }
      if (claim.edition_size == null || claim.edition_size <= 0) {
        setToast({
          message: "Enter a valid edition size.",
          type: "error",
        });
        return;
      }
      if (!claim.metadata_location) {
        setToast({
          message: "Add a metadata location before continuing.",
          type: "error",
        });
        return;
      }

      const phase = phaseData.find((item) => item.key === phaseKey);
      if (!phase) {
        setToast({
          message: "Phase configuration was not found.",
          type: "error",
        });
        return;
      }

      const phaseWriteConfig = getPhaseWriteConfig(
        phaseAllowlistWindows[phaseKey],
        phaseKey,
        phase.root?.merkle_root
      );
      if ("error" in phaseWriteConfig) {
        setToast({ message: phaseWriteConfig.error, type: "error" });
        return;
      }
      const { startDate, endDate, merkleRoot } = phaseWriteConfig;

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
          setToast({ message: "Enter a valid ETH cost.", type: "error" });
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
      setToast,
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
        | "Airdrop Network Museum"
        | "Airdrop Subscriptions"
        | "Airdrop to Research";
      mintingClaimAction?: string | null;
      manualCategory?: string;
    }) => {
      if (!isInitialized) {
        setToast({
          message: "Initialize this claim before airdropping.",
          type: "error",
        });
        return;
      }

      if (!entries || entries.length === 0) {
        setToast({
          message: `${actionLabel} has no recipients`,
          type: "error",
        });
        return;
      }

      runConnectedAction(() => {
        const payload = getAirdropWritePayload(entries);
        if (!payload) {
          setToast({
            message: `${actionLabel} has no valid recipients/amounts`,
            type: "error",
          });
          return;
        }
        const { recipients, amounts, airdrop } = payload;
        setClaimTxModal({ status: "confirm_wallet", actionLabel, airdrop });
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
      isInitialized,
      setToast,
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
        setToast({
          message: "Initialize this claim before airdropping.",
          type: "error",
        });
        return;
      }
      if (researchAirdropCount <= 0) {
        setToast({
          message: "No research airdrop is needed.",
          type: "error",
        });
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
    [isInitialized, researchAirdropCount, runAirdropWrite, setToast]
  );
  const runPayArtistWrite = useCallback(
    (mintingClaimAction: string | null) => {
      if (payArtistAddressLoading) {
        setToast({
          message: "Wait for the payment address to finish resolving.",
          type: "error",
        });
        return;
      }
      if (!payArtistAmountEth.trim() || payArtistAmountWei == null) {
        setToast({
          message: "Enter a valid artist payment in ETH.",
          type: "error",
        });
        return;
      }
      if (payArtistAddressHasEnsError) {
        setToast({
          message: "Couldn't resolve the payment address ENS.",
          type: "error",
        });
        return;
      }
      if (!payArtistResolvedAddressTrimmed) {
        setToast({
          message: "Enter a payment address.",
          type: "error",
        });
        return;
      }
      if (!payArtistAddressValid) {
        setToast({
          message: "Enter a valid payment address.",
          type: "error",
        });
        return;
      }

      runConnectedAction(() => {
        const amountEth = payArtistAmountEth.trim();
        let amountWei: bigint;
        try {
          amountWei = parseEther(amountEth);
        } catch {
          setToast({
            message: "Enter a valid artist payment in ETH.",
            type: "error",
          });
          return;
        }
        const resolvedAddress = payArtistResolvedAddressTrimmed.trim();
        if (amountWei <= 0n || !isAddress(resolvedAddress)) {
          setToast({
            message:
              amountWei <= 0n
                ? "Enter a valid artist payment in ETH."
                : "Enter a valid payment address.",
            type: "error",
          });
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
                FAILED_SUBMIT_TRANSACTION_MESSAGE
              ),
              actionLabel: "Pay Artist",
            });
          }
        }
        void submitPayment();
      });
    },
    [
      payArtistAmountEth,
      payArtistAmountWei,
      payArtistAddressLoading,
      payArtistAddressHasEnsError,
      payArtistResolvedAddressTrimmed,
      payArtistAddressValid,
      setToast,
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
        setToast({
          message: `Target edition size cannot exceed claim max (${editionSizeLimit})`,
          type: "error",
        });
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
    [claim?.edition_size, manifoldClaim?.totalMax, setToast]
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

  useEffect(() => {
    if (claimWrite.error) {
      pendingMintingClaimActionRef.current = null;
      setClaimTxModal((prev) => ({
        airdrop: prev?.airdrop,
        status: "error",
        message: getErrorMessage(
          claimWrite.error,
          FAILED_SUBMIT_TRANSACTION_MESSAGE
        ),
        txHash: prev?.txHash,
        actionLabel: prev?.actionLabel,
      }));
    }
  }, [claimWrite.error]);

  useEffect(() => {
    if (payArtistWrite.error) {
      pendingPayArtistMintingClaimActionRef.current = null;
      setPayArtistTxModal((prev) => ({
        status: "error",
        message: getErrorMessage(
          payArtistWrite.error,
          FAILED_SUBMIT_TRANSACTION_MESSAGE
        ),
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

  const handleConfirmedClaim = useEffectEvent((txHash: Hash) => {
    if (handledClaimWriteSuccessTxHashRef.current === txHash) return;
    handledClaimWriteSuccessTxHashRef.current = txHash;
    const pendingMintingClaimAction = pendingMintingClaimActionRef.current;
    pendingMintingClaimActionRef.current = null;
    const isMuseum =
      pendingMintingClaimAction === NETWORK_MUSEUM_AIRDROP_ACTION;
    const confirmedHash = getMuseumReceiptHash(
      txHash,
      claimReceipt?.transactionHash,
      repricedClaimTransaction.current
    );
    if (isMuseum && !confirmedHash) {
      setClaimTxModal((prev) => ({
        ...prev,
        status: "error",
        message: "The Museum transaction was cancelled or replaced.",
      }));
      return;
    }
    refetchOnChainClaim().catch(() => undefined);
    setClaimTxModal((prev) => ({
      airdrop: prev?.airdrop,
      status: "success",
      txHash: isMuseum ? confirmedHash : txHash,
      actionLabel: prev?.actionLabel,
    }));
    if (isMuseum && confirmedHash) {
      storeMuseumReceipt(museumReceiptStorageKey, confirmedHash);
      setConfirmedMuseumReceipt({
        claim: museumClaim,
        hash: confirmedHash,
        chainId: forgeMintingChain.id,
      });
    }
    if (pendingMintingClaimAction) {
      updateMintingClaimAction({
        action: pendingMintingClaimAction,
        completed: true,
      }).catch(() => undefined);
    }
  });

  useEffect(() => {
    const txHash = claimWrite.data;
    if (txHash && waitClaimWrite.isSuccess && !claimWriteReverted) {
      // This effect event handles a wallet receipt. It is not a DOM ref callback.
      // eslint-disable-next-line react-you-might-not-need-an-effect/no-pass-ref-to-parent
      handleConfirmedClaim(txHash);
    }
  }, [claimWrite.data, waitClaimWrite.isSuccess, claimWriteReverted]);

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
    if (!txHash || (!waitClaimWrite.error && !claimWriteReverted)) return;
    if (handledClaimWriteErrorTxHashRef.current === txHash) return;
    handledClaimWriteErrorTxHashRef.current = txHash;
    pendingMintingClaimActionRef.current = null;
    setClaimTxModal((prev) => ({
      airdrop: prev?.airdrop,
      status: "error",
      txHash,
      message: getErrorMessage(waitClaimWrite.error, "Transaction failed"),
      actionLabel: prev?.actionLabel,
    }));
  }, [
    claimWrite.data,
    waitClaimWrite.error,
    claimWriteReverted,
    handledClaimWriteErrorTxHashRef,
    pendingMintingClaimActionRef,
    setClaimTxModal,
  ]);

  useEffect(() => {
    const txHash = payArtistWrite.data;
    if (!txHash || !waitPayArtistWrite.error) return;
    if (handledPayArtistWriteErrorTxHashRef.current === txHash) return;
    handledPayArtistWriteErrorTxHashRef.current = txHash;
    pendingPayArtistMintingClaimActionRef.current = null;
    setPayArtistTxModal((prev) => ({
      status: "error",
      txHash,
      message: getErrorMessage(waitPayArtistWrite.error, "Transaction failed"),
      actionLabel: prev?.actionLabel,
    }));
  }, [payArtistWrite.data, waitPayArtistWrite.error]);

  let museumReceipt;
  if (confirmedMuseumReceipt?.claim === museumClaim) {
    museumReceipt = confirmedMuseumReceipt;
  } else if (storedMuseumHash) {
    museumReceipt = { hash: storedMuseumHash, chainId: forgeMintingChain.id };
  }

  return {
    museumReceipt,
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
