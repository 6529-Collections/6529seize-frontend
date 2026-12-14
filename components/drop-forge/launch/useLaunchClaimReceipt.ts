import { useEffect, type RefObject } from "react";
import type { Hash } from "viem";
import type { UseWaitForTransactionReceiptReturnType } from "wagmi";
import { getErrorMessage } from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import type { LaunchClaimState } from "@/components/drop-forge/launch/useLaunchClaimState";
import { NETWORK_MUSEUM_AIRDROP_ACTION } from "@/constants/network-museum-airdrop";

export type LaunchWriteReceipt = Pick<
  UseWaitForTransactionReceiptReturnType,
  "data" | "error" | "isSuccess"
>;

export type RepricedClaimTransaction = RefObject<{
  original: Hash;
  replacement: Hash;
} | null>;

export function useLaunchClaimReceipt({
  txHash,
  waitClaimWrite,
  repricedClaimTransaction,
  refetchOnChainClaim,
  updateMintingClaimAction,
  museumClaim,
  chainId,
  state,
}: Readonly<{
  txHash: Hash | undefined;
  waitClaimWrite: LaunchWriteReceipt;
  repricedClaimTransaction: RepricedClaimTransaction;
  refetchOnChainClaim: () => Promise<unknown>;
  updateMintingClaimAction: (args: {
    action: string;
    completed: boolean;
  }) => Promise<void>;
  museumClaim: string;
  chainId: number;
  state: LaunchClaimState;
}>) {
  const {
    setConfirmedMuseumReceipt,
    setClaimTxModal,
    pendingMintingClaimActionRef,
    handledClaimWriteSuccessTxHashRef,
    handledClaimWriteErrorTxHashRef,
  } = state;
  const claimReceipt = waitClaimWrite.data;
  const claimWriteReverted = claimReceipt?.status === "reverted";

  useEffect(() => {
    if (!txHash || !waitClaimWrite.isSuccess || claimWriteReverted) return;
    if (handledClaimWriteSuccessTxHashRef.current === txHash) return;
    handledClaimWriteSuccessTxHashRef.current = txHash;
    const pendingMintingClaimAction = pendingMintingClaimActionRef.current;
    pendingMintingClaimActionRef.current = null;
    const isMuseum =
      pendingMintingClaimAction === NETWORK_MUSEUM_AIRDROP_ACTION;
    const confirmedHash = claimReceipt?.transactionHash ?? txHash;
    const repriced = repricedClaimTransaction.current;
    if (
      isMuseum &&
      (!claimReceipt ||
        (confirmedHash !== txHash &&
          (repriced?.original !== txHash ||
            repriced.replacement !== confirmedHash)))
    ) {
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
    if (isMuseum) {
      setConfirmedMuseumReceipt({
        claim: museumClaim,
        hash: confirmedHash,
        chainId,
      });
    }
    if (pendingMintingClaimAction) {
      updateMintingClaimAction({
        action: pendingMintingClaimAction,
        completed: true,
      }).catch(() => undefined);
    }
  }, [
    txHash,
    waitClaimWrite.isSuccess,
    claimReceipt,
    claimWriteReverted,
    repricedClaimTransaction,
    refetchOnChainClaim,
    updateMintingClaimAction,
    museumClaim,
    chainId,
    setConfirmedMuseumReceipt,
    setClaimTxModal,
    pendingMintingClaimActionRef,
    handledClaimWriteSuccessTxHashRef,
  ]);

  useEffect(() => {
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
    txHash,
    waitClaimWrite.error,
    claimWriteReverted,
    handledClaimWriteErrorTxHashRef,
    pendingMintingClaimActionRef,
    setClaimTxModal,
  ]);
}
